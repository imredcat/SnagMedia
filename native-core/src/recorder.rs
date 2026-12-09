use napi::threadsafe_function::{ErrorStrategy, ThreadsafeFunction, ThreadsafeFunctionCallMode};
use napi_derive::napi;
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

pub const SAMPLE_RATE: u32 = 48_000;
pub const CHANNELS: u16 = 2;

/// 자동 녹음 시작을 트리거하는 최소 진폭 임계값 (약 -60 dBFS).
pub const SOUND_START_THRESHOLD: u16 = 32;
/// 무음으로 간주하는 청크 RMS 진폭 임계값 (약 -48 dBFS).
pub const SILENCE_THRESHOLD: u16 = 128;
/// 종료대기 상태에서 자동 녹음 종료까지 필요한 연속 무음 시간 (1.5초).
const SILENCE_STOP_MILLIS: u64 = 1_500;

#[cfg(any(target_os = "macos", target_os = "windows"))]
type SharedPcmBuffer = Arc<Mutex<Vec<i16>>>;
#[cfg(any(target_os = "macos", target_os = "windows"))]
type AutoEventCb = Arc<dyn Fn(RecorderAutoEvent) + Send + Sync>;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RecordPhase {
    Armed,
    Recording,
    RecordingStopArmed,
}

impl RecordPhase {
    fn as_str(self) -> &'static str {
        match self {
            RecordPhase::Armed => "armed",
            RecordPhase::Recording => "recording",
            RecordPhase::RecordingStopArmed => "recording",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RecorderAutoEvent {
    AutoStarted,
    AutoStopped,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ChunkAction {
    None,
    AutoStarted,
    AutoStopped,
}

pub struct RecordedOutput {
    pub samples: Vec<i16>,
    pub sample_rate: u32,
    pub app_only: bool,
}

/// 청크의 RMS(실효값) 진폭을 계산합니다.
fn chunk_rms(interleaved: &[i16]) -> u16 {
    if interleaved.is_empty() {
        return 0;
    }
    let sum_sq: u64 = interleaved
        .iter()
        .map(|&s| {
            let v = i64::from(s);
            (v * v) as u64
        })
        .sum();
    let mean_sq = sum_sq / (interleaved.len() as u64);
    (mean_sq as f64).sqrt() as u16
}

/// 소리 감지 자동 시작 및 무음 감지 자동 종료를 제어하는 상태 머신.
pub struct AutoRecordController {
    phase: RecordPhase,
    auto_stop_on_silence: bool,
    consecutive_silence_frames: usize,
    silence_stop_frames: usize,
    trailing_keep_frames: usize,
    silence_stop_duration: Duration,
    silence_started_at: Option<Instant>,
    recording_started_at: Option<Instant>,
    stopped: bool,
}

impl AutoRecordController {
    pub fn with_sample_rate(
        initial_phase: RecordPhase,
        sample_rate: u32,
        auto_stop_on_silence: bool,
    ) -> Self {
        let rate = sample_rate.max(8_000) as usize;
        let stop_frames = (rate * SILENCE_STOP_MILLIS as usize) / 1_000;
        let keep_frames = rate / 5;
        let is_recording = initial_phase != RecordPhase::Armed;
        Self {
            phase: initial_phase,
            auto_stop_on_silence,
            consecutive_silence_frames: 0,
            silence_stop_frames: stop_frames.max(1),
            trailing_keep_frames: keep_frames,
            silence_stop_duration: Duration::from_millis(SILENCE_STOP_MILLIS),
            silence_started_at: (initial_phase == RecordPhase::RecordingStopArmed)
                .then(Instant::now),
            recording_started_at: is_recording.then(Instant::now),
            stopped: false,
        }
    }

    pub fn phase(&self) -> RecordPhase {
        self.phase
    }

    pub fn duration_ms(&self) -> u64 {
        self.recording_started_at
            .map(|t| t.elapsed().as_millis() as u64)
            .unwrap_or(0)
    }

    fn finish_with_auto_stop(&mut self, samples_out: &mut Vec<i16>) -> ChunkAction {
        let excess_frames = self
            .consecutive_silence_frames
            .saturating_sub(self.trailing_keep_frames);
        let trim_samples = excess_frames * usize::from(CHANNELS);
        let new_len = samples_out.len().saturating_sub(trim_samples);
        samples_out.truncate(new_len);
        self.stopped = true;
        ChunkAction::AutoStopped
    }

    /// 오디오 콜백이 멈춘 경우에도 경과 시간 기준으로 무음 타임아웃을 확인합니다.
    pub fn check_silence_timeout(&mut self, samples_out: &mut Vec<i16>) -> ChunkAction {
        if self.stopped || self.phase != RecordPhase::RecordingStopArmed {
            return ChunkAction::None;
        }
        if self
            .silence_started_at
            .is_some_and(|started| started.elapsed() >= self.silence_stop_duration)
        {
            return self.finish_with_auto_stop(samples_out);
        }
        ChunkAction::None
    }

    pub fn process_chunk(
        &mut self,
        interleaved: &[i16],
        samples_out: &mut Vec<i16>,
    ) -> ChunkAction {
        if self.stopped {
            return ChunkAction::None;
        }

        let frames = interleaved.len() / usize::from(CHANNELS);

        match self.phase {
            RecordPhase::Armed => {
                let peak = interleaved
                    .iter()
                    .map(|s| s.unsigned_abs())
                    .max()
                    .unwrap_or(0);
                if peak >= SOUND_START_THRESHOLD {
                    self.phase = if self.auto_stop_on_silence {
                        RecordPhase::RecordingStopArmed
                    } else {
                        RecordPhase::Recording
                    };
                    self.consecutive_silence_frames = 0;
                    self.silence_started_at = None;
                    self.recording_started_at = Some(Instant::now());
                    samples_out.extend_from_slice(interleaved);
                    ChunkAction::AutoStarted
                } else {
                    ChunkAction::None
                }
            }
            RecordPhase::Recording => {
                samples_out.extend_from_slice(interleaved);
                if chunk_rms(interleaved) < SILENCE_THRESHOLD {
                    self.consecutive_silence_frames =
                        self.consecutive_silence_frames.saturating_add(frames);
                } else {
                    self.consecutive_silence_frames = 0;
                }
                ChunkAction::None
            }
            RecordPhase::RecordingStopArmed => {
                samples_out.extend_from_slice(interleaved);
                if chunk_rms(interleaved) < SILENCE_THRESHOLD {
                    self.consecutive_silence_frames =
                        self.consecutive_silence_frames.saturating_add(frames);
                    if self.silence_started_at.is_none() {
                        self.silence_started_at = Some(Instant::now());
                    }
                    if self.consecutive_silence_frames >= self.silence_stop_frames {
                        return self.finish_with_auto_stop(samples_out);
                    }
                } else {
                    self.consecutive_silence_frames = 0;
                    self.silence_started_at = None;
                }
                ChunkAction::None
            }
        }
    }
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
struct SilenceWatchdog {
    stop_flag: Arc<AtomicBool>,
    handle: Option<std::thread::JoinHandle<()>>,
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
impl SilenceWatchdog {
    fn start(
        controller: Arc<Mutex<AutoRecordController>>,
        samples: SharedPcmBuffer,
        auto_stopped_sent: Arc<AtomicBool>,
        on_auto_event: AutoEventCb,
    ) -> Self {
        let stop_flag = Arc::new(AtomicBool::new(false));
        let flag_clone = Arc::clone(&stop_flag);
        let handle = std::thread::spawn(move || {
            while !flag_clone.load(Ordering::Relaxed) {
                std::thread::park_timeout(Duration::from_millis(100));
                if flag_clone.load(Ordering::Relaxed)
                    || auto_stopped_sent.load(Ordering::Relaxed)
                {
                    break;
                }

                let action = {
                    let Ok(mut ctrl) = controller.lock() else {
                        continue;
                    };
                    let Ok(mut out) = samples.lock() else {
                        continue;
                    };
                    ctrl.check_silence_timeout(&mut out)
                };

                if matches!(action, ChunkAction::AutoStopped)
                    && !auto_stopped_sent.swap(true, Ordering::SeqCst)
                {
                    on_auto_event(RecorderAutoEvent::AutoStopped);
                    break;
                }
            }
        });
        Self {
            stop_flag,
            handle: Some(handle),
        }
    }
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
impl Drop for SilenceWatchdog {
    fn drop(&mut self) {
        self.stop_flag.store(true, Ordering::Relaxed);
        if let Some(handle) = self.handle.take() {
            handle.thread().unpark();
            let _ = handle.join();
        }
    }
}

/// 정규화된 f32 PCM 샘플(-1.0..=1.0)을 16비트 정수 샘플로 변환합니다.
pub fn f32_to_i16(sample: f32) -> i16 {
    (sample.clamp(-1.0, 1.0) * i16::MAX as f32).round() as i16
}

/// 채널별 f32 버퍼 목록을 인터리빙된 스테레오 i16 PCM 샘플 벡터로 변환합니다.
pub fn extract_interleaved_i16(channel_buffers: &[Vec<f32>]) -> Vec<i16> {
    if channel_buffers.is_empty() {
        return Vec::new();
    }
    if channel_buffers.len() >= 2 {
        let ch0 = &channel_buffers[0];
        let ch1 = &channel_buffers[1];
        let frames = ch0.len().min(ch1.len());
        let mut out = Vec::with_capacity(frames * 2);
        for i in 0..frames {
            out.push(f32_to_i16(ch0[i]));
            out.push(f32_to_i16(ch1[i]));
        }
        out
    } else {
        let ch0 = &channel_buffers[0];
        let mut out = Vec::with_capacity(ch0.len() * 2);
        for &s in ch0 {
            let sample = f32_to_i16(s);
            out.push(sample);
            out.push(sample);
        }
        out
    }
}

/// 인터리빙된 16비트 스테레오 PCM을 MP3(192kbps, Quality::Best) 파일로 인코딩해 기록합니다.
pub struct Mp3Writer {
    encoder: mp3lame_encoder::Encoder,
    file: BufWriter<File>,
    out_buf: Vec<u8>,
}

impl Mp3Writer {
    pub fn create_with_rate(path: &Path, sample_rate: u32) -> Result<Self, String> {
        let mut builder = mp3lame_encoder::Builder::new()
            .ok_or_else(|| "MP3 인코더 빌더 생성 실패".to_string())?;
        builder
            .set_num_channels(CHANNELS as u8)
            .map_err(|e| format!("MP3 채널 설정 실패: {e:?}"))?;
        builder
            .set_sample_rate(sample_rate)
            .map_err(|e| format!("MP3 샘플레이트 설정 실패: {e:?}"))?;
        builder
            .set_brate(mp3lame_encoder::Bitrate::Kbps192)
            .map_err(|e| format!("MP3 비트레이트 설정 실패: {e:?}"))?;
        builder
            .set_quality(mp3lame_encoder::Quality::Best)
            .map_err(|e| format!("MP3 품질 설정 실패: {e:?}"))?;

        let encoder = builder
            .build()
            .map_err(|e| format!("MP3 인코더 초기화 실패: {e:?}"))?;

        let file = File::create(path).map_err(|e| format!("MP3 파일 생성 실패: {e}"))?;
        Ok(Self {
            encoder,
            file: BufWriter::new(file),
            out_buf: Vec::new(),
        })
    }

    pub fn write_interleaved_pcm(&mut self, interleaved: &[i16]) -> Result<(), String> {
        if interleaved.len() < 2 {
            return Ok(());
        }
        let usable_len = interleaved.len() - (interleaved.len() % 2);
        let frame_count = usable_len / 2;

        self.out_buf.clear();
        self.out_buf
            .reserve(mp3lame_encoder::max_required_buffer_size(frame_count));
        self.encoder
            .encode_to_vec(
                mp3lame_encoder::InterleavedPcm(&interleaved[..usable_len]),
                &mut self.out_buf,
            )
            .map_err(|e| format!("MP3 인코딩 실패: {e:?}"))?;

        self.file
            .write_all(&self.out_buf)
            .map_err(|e| format!("MP3 파일 쓰기 실패: {e}"))
    }

    pub fn finalize(mut self) -> Result<(), String> {
        self.out_buf.clear();
        self.out_buf.reserve(16_384);
        self.encoder
            .flush_to_vec::<mp3lame_encoder::FlushNoGap>(&mut self.out_buf)
            .map_err(|e| format!("MP3 스트림 플러시 실패: {e:?}"))?;

        self.file
            .write_all(&self.out_buf)
            .map_err(|e| format!("MP3 마무리 쓰기 실패: {e}"))?;
        self.file
            .flush()
            .map_err(|e| format!("MP3 파일 버퍼 플러시 실패: {e}"))
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use super::{
        extract_interleaved_i16, f32_to_i16, AutoEventCb, AutoRecordController, ChunkAction,
        RecordPhase, RecordedOutput, RecorderAutoEvent, SharedPcmBuffer, SilenceWatchdog,
        CHANNELS, SAMPLE_RATE,
    };
    use cidre::core_audio::hardware::{
        aggregate_device_keys as agg_keys, sub_tap_keys, StartedDevice,
    };
    use cidre::core_audio::{
        device_start, AggregateDevice, Device, DeviceIoProcId, Obj, Process, System, TapDesc,
        TapGuard, TapMuteBehavior,
    };
    use cidre::{cat, cf, ns, os};
    use screencapturekit::prelude::*;
    use std::collections::{HashSet, VecDeque};
    use std::process::Command;
    use std::sync::atomic::{AtomicBool, AtomicU16, AtomicU64, Ordering};
    use std::sync::{Arc, Mutex};

    /// 현재 Electron 메인 프로세스와 모든 하위 프로세스(Renderer, AudioService 등)의 AudioObjectID를 수집합니다.
    fn collect_app_audio_object_ids() -> Vec<u32> {
        let root_pid = std::process::id() as i32;
        let mut target_pids = HashSet::new();
        target_pids.insert(root_pid);

        if let Ok(output) = Command::new("/bin/ps").args(["-eo", "pid=,ppid="]).output() {
            let text = String::from_utf8_lossy(&output.stdout);
            let mut edges: Vec<(i32, i32)> = Vec::new();
            for line in text.lines() {
                let mut parts = line.split_whitespace();
                if let (Some(p_str), Some(pp_str)) = (parts.next(), parts.next()) {
                    if let (Ok(pid), Ok(ppid)) = (p_str.parse::<i32>(), pp_str.parse::<i32>()) {
                        edges.push((pid, ppid));
                    }
                }
            }

            let mut queue = VecDeque::new();
            queue.push_back(root_pid);
            while let Some(parent) = queue.pop_front() {
                for &(pid, ppid) in &edges {
                    if ppid == parent && target_pids.insert(pid) {
                        queue.push_back(pid);
                    }
                }
            }
        }

        let mut obj_ids: Vec<u32> = Vec::new();
        for &pid in &target_pids {
            if let Ok(proc_obj) = Process::with_pid(pid) {
                if proc_obj.0 != Obj::UNKNOWN {
                    let id = proc_obj.0 .0;
                    if id != 0 && !obj_ids.contains(&id) {
                        obj_ids.push(id);
                    }
                }
            }
        }

        if let Ok(all_procs) = Process::list() {
            for proc_obj in all_procs {
                let Ok(pid) = proc_obj.pid() else {
                    continue;
                };
                if target_pids.contains(&pid) {
                    let id = proc_obj.0 .0;
                    if id != 0 && !obj_ids.contains(&id) {
                        obj_ids.push(id);
                    }
                }
            }
        }

        obj_ids
    }

    struct TapIoContext {
        samples: SharedPcmBuffer,
        controller: Arc<Mutex<AutoRecordController>>,
        on_auto_event: AutoEventCb,
        auto_stopped_sent: Arc<AtomicBool>,
        captured_frames: AtomicU64,
        peak_level: AtomicU16,
    }

    extern "C" fn tap_io_proc(
        _device: Device,
        _now: &cat::AudioTimeStamp,
        input_data: &cat::AudioBufList<1>,
        _input_time: &cat::AudioTimeStamp,
        _output_data: &mut cat::AudioBufList<1>,
        _output_time: &cat::AudioTimeStamp,
        client_data: Option<&mut TapIoContext>,
    ) -> os::Status {
        let Some(ctx) = client_data else {
            return os::Status::NO_ERR;
        };
        if ctx.auto_stopped_sent.load(Ordering::Relaxed) {
            return os::Status::NO_ERR;
        }

        let buf = &input_data.buffers[0];
        if buf.data.is_null() || buf.data_bytes_size < 4 {
            return os::Status::NO_ERR;
        }

        let float_count = (buf.data_bytes_size as usize) / std::mem::size_of::<f32>();
        let floats = unsafe { std::slice::from_raw_parts(buf.data as *const f32, float_count) };
        let channels = buf.number_channels.max(1);

        let mut interleaved = Vec::with_capacity(if channels == 1 {
            floats.len() * 2
        } else {
            floats.len()
        });
        if channels == 1 {
            for &s in floats {
                let sample = f32_to_i16(s);
                interleaved.push(sample);
                interleaved.push(sample);
            }
        } else if channels == 2 {
            for &s in floats {
                interleaved.push(f32_to_i16(s));
            }
        } else {
            for frame in floats.chunks_exact(channels as usize) {
                interleaved.push(f32_to_i16(frame[0]));
                interleaved.push(f32_to_i16(frame[1]));
            }
        }

        if interleaved.is_empty() {
            return os::Status::NO_ERR;
        }

        let (action, phase_recording) = {
            let Ok(mut ctrl) = ctx.controller.lock() else {
                return os::Status::NO_ERR;
            };
            let Ok(mut out) = ctx.samples.lock() else {
                return os::Status::NO_ERR;
            };
            let act = ctrl.process_chunk(&interleaved, &mut out);
            (act, ctrl.phase() != RecordPhase::Armed)
        };

        if !matches!(action, ChunkAction::None) || phase_recording {
            let frames = (interleaved.len() / usize::from(CHANNELS)) as u64;
            ctx.captured_frames.fetch_add(frames, Ordering::Relaxed);
            let max_sample = interleaved
                .iter()
                .map(|s| s.unsigned_abs())
                .max()
                .unwrap_or(0);
            ctx.peak_level.fetch_max(max_sample, Ordering::Relaxed);
        }

        match action {
            ChunkAction::None => {}
            ChunkAction::AutoStarted => {
                (ctx.on_auto_event)(RecorderAutoEvent::AutoStarted);
            }
            ChunkAction::AutoStopped => {
                if !ctx.auto_stopped_sent.swap(true, Ordering::SeqCst) {
                    (ctx.on_auto_event)(RecorderAutoEvent::AutoStopped);
                }
            }
        }

        os::Status::NO_ERR
    }

    struct CoreAudioTapRecorder {
        started_device: Option<StartedDevice<AggregateDevice>>,
        agg_device: Option<AggregateDevice>,
        ctx_ptr: *mut TapIoContext,
        _tap: TapGuard,
        _watchdog: SilenceWatchdog,
        controller: Arc<Mutex<AutoRecordController>>,
        sample_rate: u32,
    }

    unsafe impl Send for CoreAudioTapRecorder {}

    impl CoreAudioTapRecorder {
        fn start(
            initial_phase: RecordPhase,
            auto_stop_on_silence: bool,
            on_auto_event: AutoEventCb,
        ) -> Result<Self, String> {
            let target_ids = collect_app_audio_object_ids();
            if target_ids.is_empty() {
                return Err("앱 오디오 프로세스(AudioObjectID)를 찾지 못했습니다.".to_string());
            }

            let nums: Vec<_> = target_ids.iter().map(|&id| ns::Number::with_u32(id)).collect();
            let ns_array = ns::Array::from_slice_retained(&nums);
            let mut tap_desc = TapDesc::with_stereo_mixdown_of_processes(&ns_array);
            tap_desc.set_mute_behavior(TapMuteBehavior::Unmuted);

            let tap = tap_desc
                .create_process_tap()
                .map_err(|e| format!("Core Audio Process Tap 생성 실패: {e:?}"))?;

            let tap_uid = tap
                .uid()
                .map_err(|e| format!("Tap UID 조회 실패: {e:?}"))?;
            let sample_rate = tap
                .asbd()
                .map(|asbd| asbd.sample_rate.round() as u32)
                .ok()
                .filter(|&r| r >= 8_000)
                .unwrap_or(SAMPLE_RATE);

            let tap_dict = cf::DictionaryOf::with_keys_values(
                &[sub_tap_keys::uid(), sub_tap_keys::drift_compensation()],
                &[
                    tap_uid.as_type_ref(),
                    cf::Boolean::value_true().as_type_ref(),
                ],
            );
            let tap_list = cf::ArrayOf::from_slice(&[tap_dict.as_ref()]);

            let agg_uid = cf::Uuid::new().to_cf_string();
            let output_uid = System::default_output_device()
                .ok()
                .and_then(|d| d.uid().ok());
            let agg_desc = if let Some(ref uid) = output_uid {
                cf::DictionaryOf::with_keys_values(
                    &[
                        agg_keys::is_private(),
                        agg_keys::is_stacked(),
                        agg_keys::tap_auto_start(),
                        agg_keys::name(),
                        agg_keys::uid(),
                        agg_keys::tap_list(),
                        agg_keys::main_sub_device(),
                    ],
                    &[
                        cf::Boolean::value_true().as_type_ref(),
                        cf::Boolean::value_false().as_type_ref(),
                        cf::Boolean::value_true().as_type_ref(),
                        cf::str!(c"SnagMediaTap").as_type_ref(),
                        agg_uid.as_type_ref(),
                        tap_list.as_type_ref(),
                        uid.as_type_ref(),
                    ],
                )
            } else {
                cf::DictionaryOf::with_keys_values(
                    &[
                        agg_keys::is_private(),
                        agg_keys::is_stacked(),
                        agg_keys::tap_auto_start(),
                        agg_keys::name(),
                        agg_keys::uid(),
                        agg_keys::tap_list(),
                    ],
                    &[
                        cf::Boolean::value_true().as_type_ref(),
                        cf::Boolean::value_false().as_type_ref(),
                        cf::Boolean::value_true().as_type_ref(),
                        cf::str!(c"SnagMediaTap").as_type_ref(),
                        agg_uid.as_type_ref(),
                        tap_list.as_type_ref(),
                    ],
                )
            };
            let agg_device = AggregateDevice::with_desc(&agg_desc)
                .map_err(|e| format!("AggregateDevice 생성 실패: {e:?}"))?;

            let samples: SharedPcmBuffer = Arc::new(Mutex::new(Vec::new()));
            let controller = Arc::new(Mutex::new(AutoRecordController::with_sample_rate(
                initial_phase,
                sample_rate,
                auto_stop_on_silence,
            )));
            let auto_stopped_sent = Arc::new(AtomicBool::new(false));
            let ctx_ptr = Box::into_raw(Box::new(TapIoContext {
                samples: Arc::clone(&samples),
                controller: Arc::clone(&controller),
                on_auto_event: Arc::clone(&on_auto_event),
                auto_stopped_sent: Arc::clone(&auto_stopped_sent),
                captured_frames: AtomicU64::new(0),
                peak_level: AtomicU16::new(0),
            }));

            let ctx_ref = unsafe { &mut *ctx_ptr };
            let proc_id: DeviceIoProcId =
                match agg_device.create_io_proc_id(tap_io_proc, Some(ctx_ref)) {
                    Ok(id) => id,
                    Err(e) => {
                        unsafe { drop(Box::from_raw(ctx_ptr)) };
                        return Err(format!("IOProc 등록 실패: {e:?}"));
                    }
                };

            let dev_handle = unsafe { std::ptr::read(&agg_device) };
            let started = match device_start(dev_handle, Some(proc_id)) {
                Ok(s) => s,
                Err(e) => {
                    drop(agg_device);
                    unsafe { drop(Box::from_raw(ctx_ptr)) };
                    return Err(format!("Process Tap 장치 시작 실패: {e:?}"));
                }
            };

            let watchdog = SilenceWatchdog::start(
                Arc::clone(&controller),
                samples,
                auto_stopped_sent,
                on_auto_event,
            );

            Ok(Self {
                started_device: Some(started),
                agg_device: Some(agg_device),
                ctx_ptr,
                _tap: tap,
                _watchdog: watchdog,
                controller,
                sample_rate,
            })
        }

        fn status(&self) -> (String, u64) {
            self.controller
                .lock()
                .map(|c| (c.phase().as_str().to_string(), c.duration_ms()))
                .unwrap_or_else(|_| ("recording".to_string(), 0))
        }

        fn stop(mut self) -> Result<RecordedOutput, String> {
            if let Some(started) = self.started_device.take() {
                drop(started);
            }
            if let Some(agg) = self.agg_device.take() {
                drop(agg);
            }
            let ctx = unsafe { Box::from_raw(self.ctx_ptr) };

            let mut guard = ctx
                .samples
                .lock()
                .map_err(|_| "녹음 버퍼 잠금 실패".to_string())?;
            Ok(RecordedOutput {
                samples: std::mem::take(&mut *guard),
                sample_rate: self.sample_rate,
                app_only: true,
            })
        }
    }

    struct NoopScreenHandler;

    impl SCStreamOutputTrait for NoopScreenHandler {
        fn did_output_sample_buffer(
            &self,
            _sample: CMSampleBuffer,
            _output_type: SCStreamOutputType,
        ) {
        }
    }

    struct AudioCaptureHandler {
        samples: SharedPcmBuffer,
        controller: Arc<Mutex<AutoRecordController>>,
        on_auto_event: AutoEventCb,
        auto_stopped_sent: Arc<AtomicBool>,
    }

    impl SCStreamOutputTrait for AudioCaptureHandler {
        fn did_output_sample_buffer(&self, sample: CMSampleBuffer, output_type: SCStreamOutputType) {
            if !matches!(output_type, SCStreamOutputType::Audio) {
                return;
            }
            if self.auto_stopped_sent.load(Ordering::Relaxed) {
                return;
            }
            let Ok(audio_buffer_list) = sample.audio_buffer_list() else {
                return;
            };
            let mut channels: Vec<Vec<f32>> = Vec::new();
            for buffer in &audio_buffer_list {
                let data = buffer.data();
                if data.is_empty() {
                    continue;
                }
                let samples: Vec<f32> = data
                    .as_chunks::<4>()
                    .0
                    .iter()
                    .map(|&c| f32::from_le_bytes(c))
                    .collect();
                if !samples.is_empty() {
                    channels.push(samples);
                }
            }
            let interleaved = extract_interleaved_i16(&channels);
            if interleaved.is_empty() {
                return;
            }

            let action = {
                let Ok(mut ctrl) = self.controller.lock() else {
                    return;
                };
                let Ok(mut buf) = self.samples.lock() else {
                    return;
                };
                ctrl.process_chunk(&interleaved, &mut buf)
            };

            match action {
                ChunkAction::None => {}
                ChunkAction::AutoStarted => {
                    (self.on_auto_event)(RecorderAutoEvent::AutoStarted);
                }
                ChunkAction::AutoStopped => {
                    if !self.auto_stopped_sent.swap(true, Ordering::SeqCst) {
                        (self.on_auto_event)(RecorderAutoEvent::AutoStopped);
                    }
                }
            }
        }
    }

    struct ScreenCaptureRecorder {
        stream: SCStream,
        samples: SharedPcmBuffer,
        controller: Arc<Mutex<AutoRecordController>>,
        _watchdog: SilenceWatchdog,
    }

    unsafe impl Send for ScreenCaptureRecorder {}

    impl ScreenCaptureRecorder {
        fn start(
            initial_phase: RecordPhase,
            auto_stop_on_silence: bool,
            on_auto_event: AutoEventCb,
        ) -> Result<Self, String> {
            let samples: SharedPcmBuffer = Arc::new(Mutex::new(Vec::new()));
            let controller = Arc::new(Mutex::new(AutoRecordController::with_sample_rate(
                initial_phase,
                SAMPLE_RATE,
                auto_stop_on_silence,
            )));
            let auto_stopped_sent = Arc::new(AtomicBool::new(false));

            let content = SCShareableContent::get().map_err(|e| {
                format!(
                    "오디오 캡처 권한 또는 화면 공유 콘텐츠를 가져오지 못했습니다: {e}\n\n\
                     macOS [시스템 설정 > 개인정보 보호 및 보안 > 화면 및 시스템 오디오 녹음]에서 \
                     앱 권한이 허용되어 있는지 확인해주세요."
                )
            })?;

            let displays = content.displays();
            let display = displays
                .first()
                .ok_or_else(|| "사용 가능한 디스플레이를 찾지 못했습니다.".to_string())?;

            let filter = SCContentFilter::create()
                .with_display(display)
                .with_excluding_windows(&[])
                .build()
                .map_err(|e| format!("캡처 필터 생성 실패: {e}"))?;

            let config = SCStreamConfiguration::new()
                .with_width(64)
                .with_height(64)
                .with_minimum_frame_interval(&CMTime::new(1, 1))
                .with_captures_audio(true)
                .with_excludes_current_process_audio(false)
                .with_sample_rate(SAMPLE_RATE as i32)
                .with_channel_count(i32::from(CHANNELS));

            let mut stream =
                SCStream::new(&filter, &config).map_err(|e| format!("캡처 스트림 생성 실패: {e}"))?;
            let handler = AudioCaptureHandler {
                samples: Arc::clone(&samples),
                controller: Arc::clone(&controller),
                on_auto_event: Arc::clone(&on_auto_event),
                auto_stopped_sent: Arc::clone(&auto_stopped_sent),
            };
            stream
                .add_output_handler(NoopScreenHandler, SCStreamOutputType::Screen)
                .map_err(|e| format!("화면 핸들러 등록 실패: {e}"))?;
            stream
                .add_output_handler(handler, SCStreamOutputType::Audio)
                .map_err(|e| format!("오디오 핸들러 등록 실패: {e}"))?;
            stream
                .start_capture()
                .map_err(|e| format!("오디오 캡처 시작 실패: {e}"))?;

            let watchdog = SilenceWatchdog::start(
                Arc::clone(&controller),
                Arc::clone(&samples),
                auto_stopped_sent,
                on_auto_event,
            );

            Ok(Self {
                stream,
                samples,
                controller,
                _watchdog: watchdog,
            })
        }

        fn status(&self) -> (String, u64) {
            self.controller
                .lock()
                .map(|c| (c.phase().as_str().to_string(), c.duration_ms()))
                .unwrap_or_else(|_| ("recording".to_string(), 0))
        }

        fn stop(self) -> Result<RecordedOutput, String> {
            let _ = self.stream.stop_capture();
            let mut guard = self
                .samples
                .lock()
                .map_err(|_| "녹음 버퍼 잠금 실패".to_string())?;
            Ok(RecordedOutput {
                samples: std::mem::take(&mut *guard),
                sample_rate: SAMPLE_RATE,
                app_only: false,
            })
        }
    }

    enum RecorderBackend {
        Tap(CoreAudioTapRecorder),
        ScreenCapture(ScreenCaptureRecorder),
    }

    pub struct AudioRecorder(RecorderBackend);

    impl AudioRecorder {
        pub fn start<F>(
            initial_phase: RecordPhase,
            auto_stop_on_silence: bool,
            on_auto_event: F,
        ) -> Result<Self, String>
        where
            F: Fn(RecorderAutoEvent) + Send + Sync + 'static,
        {
            let cb: AutoEventCb = Arc::new(on_auto_event);
            match CoreAudioTapRecorder::start(initial_phase, auto_stop_on_silence, Arc::clone(&cb))
            {
                Ok(tap_rec) => Ok(Self(RecorderBackend::Tap(tap_rec))),
                Err(_) => ScreenCaptureRecorder::start(initial_phase, auto_stop_on_silence, cb)
                    .map(|r| Self(RecorderBackend::ScreenCapture(r))),
            }
        }

        pub fn status(&self) -> (String, u64) {
            match &self.0 {
                RecorderBackend::Tap(r) => r.status(),
                RecorderBackend::ScreenCapture(r) => r.status(),
            }
        }

        pub fn stop(self) -> Result<RecordedOutput, String> {
            match self.0 {
                RecorderBackend::Tap(r) => r.stop(),
                RecorderBackend::ScreenCapture(r) => r.stop(),
            }
        }
    }
}

#[cfg(target_os = "windows")]
mod platform {
    use super::{
        f32_to_i16, AutoEventCb, AutoRecordController, ChunkAction, RecordPhase, RecordedOutput,
        RecorderAutoEvent, SharedPcmBuffer, SilenceWatchdog, CHANNELS,
    };
    use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
    use cpal::SampleFormat;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Arc, Mutex};

    struct WinCaptureCtx {
        samples: SharedPcmBuffer,
        controller: Arc<Mutex<AutoRecordController>>,
        on_auto_event: AutoEventCb,
        auto_stopped_sent: Arc<AtomicBool>,
        src_channels: usize,
    }

    fn push_interleaved_from_i16(ctx: &WinCaptureCtx, raw_i16: &[i16]) {
        if ctx.auto_stopped_sent.load(Ordering::Relaxed) || raw_i16.is_empty() {
            return;
        }
        let ch = ctx.src_channels.max(1);
        let mut interleaved = Vec::with_capacity(if ch == 1 {
            raw_i16.len() * 2
        } else {
            raw_i16.len()
        });
        match ch {
            1 => {
                for &s in raw_i16 {
                    interleaved.push(s);
                    interleaved.push(s);
                }
            }
            2 => interleaved.extend_from_slice(raw_i16),
            n => {
                for frame in raw_i16.chunks_exact(n) {
                    interleaved.push(frame[0]);
                    interleaved.push(frame[1]);
                }
            }
        }
        if interleaved.is_empty() {
            return;
        }

        let action = {
            let Ok(mut ctrl) = ctx.controller.lock() else {
                return;
            };
            let Ok(mut out) = ctx.samples.lock() else {
                return;
            };
            ctrl.process_chunk(&interleaved, &mut out)
        };

        match action {
            ChunkAction::None => {}
            ChunkAction::AutoStarted => {
                (ctx.on_auto_event)(RecorderAutoEvent::AutoStarted);
            }
            ChunkAction::AutoStopped => {
                if !ctx.auto_stopped_sent.swap(true, Ordering::SeqCst) {
                    (ctx.on_auto_event)(RecorderAutoEvent::AutoStopped);
                }
            }
        }
    }

    pub struct AudioRecorder {
        _stream: cpal::Stream,
        ctx: Arc<WinCaptureCtx>,
        _watchdog: SilenceWatchdog,
        sample_rate: u32,
    }

    unsafe impl Send for AudioRecorder {}

    impl AudioRecorder {
        pub fn start<F>(
            initial_phase: RecordPhase,
            auto_stop_on_silence: bool,
            on_auto_event: F,
        ) -> Result<Self, String>
        where
            F: Fn(RecorderAutoEvent) + Send + Sync + 'static,
        {
            let host = cpal::default_host();
            let device = host
                .default_output_device()
                .ok_or_else(|| "Windows 기본 오디오 출력 장치를 찾을 수 없습니다.".to_string())?;
            let supported = device
                .default_output_config()
                .map_err(|e| format!("오디오 출력 장치 설정 조회 실패: {e}"))?;

            let sample_rate = supported.sample_rate().max(8_000);
            let src_channels = usize::from(supported.channels().max(1));
            let sample_format = supported.sample_format();
            let config: cpal::StreamConfig = supported.into();

            let samples: SharedPcmBuffer = Arc::new(Mutex::new(Vec::new()));
            let controller = Arc::new(Mutex::new(AutoRecordController::with_sample_rate(
                initial_phase,
                sample_rate,
                auto_stop_on_silence,
            )));
            let auto_stopped_sent = Arc::new(AtomicBool::new(false));
            let cb: AutoEventCb = Arc::new(on_auto_event);

            let ctx = Arc::new(WinCaptureCtx {
                samples: Arc::clone(&samples),
                controller: Arc::clone(&controller),
                on_auto_event: Arc::clone(&cb),
                auto_stopped_sent: Arc::clone(&auto_stopped_sent),
                src_channels,
            });

            let err_fn = |err| {
                eprintln!("[recorder/wasapi] stream error: {err}");
            };

            let stream = match sample_format {
                SampleFormat::F32 => {
                    let c = Arc::clone(&ctx);
                    device.build_input_stream(
                        config,
                        move |data: &[f32], _| {
                            let converted: Vec<i16> = data.iter().map(|&s| f32_to_i16(s)).collect();
                            push_interleaved_from_i16(&c, &converted);
                        },
                        err_fn,
                        None,
                    )
                }
                SampleFormat::I16 => {
                    let c = Arc::clone(&ctx);
                    device.build_input_stream(
                        config,
                        move |data: &[i16], _| {
                            push_interleaved_from_i16(&c, data);
                        },
                        err_fn,
                        None,
                    )
                }
                SampleFormat::I32 => {
                    let c = Arc::clone(&ctx);
                    device.build_input_stream(
                        config,
                        move |data: &[i32], _| {
                            let converted: Vec<i16> =
                                data.iter().map(|&s| (s >> 16) as i16).collect();
                            push_interleaved_from_i16(&c, &converted);
                        },
                        err_fn,
                        None,
                    )
                }
                SampleFormat::U16 => {
                    let c = Arc::clone(&ctx);
                    device.build_input_stream(
                        config,
                        move |data: &[u16], _| {
                            let converted: Vec<i16> = data
                                .iter()
                                .map(|&s| (i32::from(s) - 32768) as i16)
                                .collect();
                            push_interleaved_from_i16(&c, &converted);
                        },
                        err_fn,
                        None,
                    )
                }
                other => {
                    return Err(format!("지원하지 않는 오디오 샘플 포맷입니다: {other:?}"));
                }
            }
            .map_err(|e| format!("WASAPI Loopback 스트림 생성 실패: {e}"))?;

            stream
                .play()
                .map_err(|e| format!("WASAPI Loopback 스트림 시작 실패: {e}"))?;

            let watchdog = SilenceWatchdog::start(
                controller,
                samples,
                auto_stopped_sent,
                cb,
            );

            Ok(Self {
                _stream: stream,
                ctx,
                _watchdog: watchdog,
                sample_rate,
            })
        }

        pub fn status(&self) -> (String, u64) {
            self.ctx
                .controller
                .lock()
                .map(|c| (c.phase().as_str().to_string(), c.duration_ms()))
                .unwrap_or_else(|_| ("recording".to_string(), 0))
        }

        pub fn stop(self) -> Result<RecordedOutput, String> {
            drop(self._stream);
            let mut guard = self
                .ctx
                .samples
                .lock()
                .map_err(|_| "녹음 버퍼 잠금 실패".to_string())?;
            Ok(RecordedOutput {
                samples: std::mem::take(&mut *guard),
                sample_rate: self.sample_rate,
                app_only: false,
            })
        }
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
mod platform {
    use super::{RecordPhase, RecordedOutput, RecorderAutoEvent};

    pub struct AudioRecorder;

    impl AudioRecorder {
        pub fn start<F>(
            _initial_phase: RecordPhase,
            _auto_stop_on_silence: bool,
            _on_auto_event: F,
        ) -> Result<Self, String>
        where
            F: Fn(RecorderAutoEvent) + Send + Sync + 'static,
        {
            Err("현재 운영체제에서는 네이티브 오디오 녹음을 지원하지 않습니다.".to_string())
        }

        pub fn status(&self) -> (String, u64) {
            ("idle".to_string(), 0)
        }

        pub fn stop(self) -> Result<RecordedOutput, String> {
            Err("현재 운영체제에서는 네이티브 오디오 녹음을 지원하지 않습니다.".to_string())
        }
    }
}

static ACTIVE_RECORDER: OnceLock<Mutex<Option<platform::AudioRecorder>>> = OnceLock::new();

fn recorder_slot() -> &'static Mutex<Option<platform::AudioRecorder>> {
    ACTIVE_RECORDER.get_or_init(|| Mutex::new(None))
}

#[napi(object)]
#[derive(Clone)]
pub struct RecordEvent {
    pub kind: String,
}

#[napi(object)]
pub struct RecordStatus {
    pub active: bool,
    pub phase: String,
    pub duration_ms: f64,
}

#[napi(object)]
pub struct RecordSaveResult {
    pub saved: bool,
    pub file_path: String,
    pub sample_rate: u32,
    pub frame_count: f64,
    pub app_only: bool,
}

#[napi]
pub fn start_native_recording(
    auto_stop_on_silence: bool,
    on_event: ThreadsafeFunction<RecordEvent, ErrorStrategy::Fatal>,
) -> napi::Result<bool> {
    let mut slot = recorder_slot()
        .lock()
        .map_err(|_| napi::Error::from_reason("녹음기 상태 잠금 실패"))?;

    if slot.is_some() {
        return Err(napi::Error::from_reason("이미 녹음이 진행 중입니다."));
    }

    let recorder = platform::AudioRecorder::start(
        RecordPhase::Armed,
        auto_stop_on_silence,
        move |evt| {
            let kind = match evt {
                RecorderAutoEvent::AutoStarted => "auto-started",
                RecorderAutoEvent::AutoStopped => "auto-stopped",
            };
            on_event.call(
                RecordEvent {
                    kind: kind.to_string(),
                },
                ThreadsafeFunctionCallMode::NonBlocking,
            );
        },
    )
    .map_err(napi::Error::from_reason)?;

    *slot = Some(recorder);
    Ok(true)
}

#[napi]
pub fn get_native_recording_status() -> RecordStatus {
    let Ok(slot) = recorder_slot().lock() else {
        return RecordStatus {
            active: false,
            phase: "idle".to_string(),
            duration_ms: 0.0,
        };
    };
    if let Some(ref rec) = *slot {
        let (phase, duration_ms) = rec.status();
        RecordStatus {
            active: true,
            phase,
            duration_ms: duration_ms as f64,
        }
    } else {
        RecordStatus {
            active: false,
            phase: "idle".to_string(),
            duration_ms: 0.0,
        }
    }
}

#[napi]
pub fn cancel_native_recording() -> napi::Result<bool> {
    let mut slot = recorder_slot()
        .lock()
        .map_err(|_| napi::Error::from_reason("녹음기 상태 잠금 실패"))?;
    if let Some(rec) = slot.take() {
        let _ = rec.stop();
        Ok(true)
    } else {
        Ok(false)
    }
}

#[napi]
pub fn stop_native_recording_and_save(dest_path: String) -> napi::Result<RecordSaveResult> {
    let rec = {
        let mut slot = recorder_slot()
            .lock()
            .map_err(|_| napi::Error::from_reason("녹음기 상태 잠금 실패"))?;
        slot.take()
            .ok_or_else(|| napi::Error::from_reason("진행 중인 녹음이 없습니다."))?
    };

    let output = rec.stop().map_err(napi::Error::from_reason)?;
    let frame_count = output.samples.len() / usize::from(CHANNELS);
    if frame_count < (output.sample_rate as usize / 2) {
        return Ok(RecordSaveResult {
            saved: false,
            file_path: String::new(),
            sample_rate: output.sample_rate,
            frame_count: frame_count as f64,
            app_only: output.app_only,
        });
    }

    let path = Path::new(&dest_path);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| napi::Error::from_reason(format!("저장 폴더 생성 실패: {e}")))?;
    }

    let mut writer =
        Mp3Writer::create_with_rate(path, output.sample_rate).map_err(napi::Error::from_reason)?;
    writer
        .write_interleaved_pcm(&output.samples)
        .map_err(napi::Error::from_reason)?;
    writer.finalize().map_err(napi::Error::from_reason)?;

    Ok(RecordSaveResult {
        saved: true,
        file_path: dest_path,
        sample_rate: output.sample_rate,
        frame_count: frame_count as f64,
        app_only: output.app_only,
    })
}
