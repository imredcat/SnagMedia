import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, Film, FolderOpen, Pause, Play, RotateCcw, Scissors, SlidersHorizontal, Trash2, Undo2, Volume2 } from 'lucide-react';
import { toMediaUrl } from './ExplorerPane';
const VIDEO_EXTS = new Set(['mp4', 'mov', 'mkv', 'webm', 'm4v', 'avi']);
function isVideoFile(path) {
    if (!path)
        return false;
    const ext = path.split('.').pop()?.toLowerCase() ?? '';
    return VIDEO_EXTS.has(ext);
}
function mapTimelineToSourceWithIndex(timelineSec, segments) {
    let acc = 0;
    for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const len = seg.end - seg.start;
        if (timelineSec <= acc + len) {
            return { srcTime: seg.start + Math.max(0, timelineSec - acc), segIndex: i };
        }
        acc += len;
    }
    return {
        srcTime: segments.length > 0 ? segments[segments.length - 1].end : timelineSec,
        segIndex: Math.max(0, segments.length - 1)
    };
}
function mapTimelineToSource(timelineSec, segments) {
    return mapTimelineToSourceWithIndex(timelineSec, segments).srcTime;
}
function trimVideoSegments(segments, keepStart, keepEnd) {
    const result = [];
    let acc = 0;
    for (const seg of segments) {
        const segLen = seg.end - seg.start;
        const segTimelineStart = acc;
        const segTimelineEnd = acc + segLen;
        acc = segTimelineEnd;
        const overlapStart = Math.max(segTimelineStart, keepStart);
        const overlapEnd = Math.min(segTimelineEnd, keepEnd);
        if (overlapEnd > overlapStart + 0.01) {
            result.push({
                start: seg.start + (overlapStart - segTimelineStart),
                end: seg.start + (overlapEnd - segTimelineStart)
            });
        }
    }
    return result;
}
function deleteVideoSegments(segments, delStart, delEnd) {
    const result = [];
    let acc = 0;
    for (const seg of segments) {
        const segLen = seg.end - seg.start;
        const segTimelineStart = acc;
        const segTimelineEnd = acc + segLen;
        acc = segTimelineEnd;
        if (delEnd <= segTimelineStart || delStart >= segTimelineEnd) {
            result.push(seg);
            continue;
        }
        if (delStart > segTimelineStart + 0.01) {
            result.push({
                start: seg.start,
                end: seg.start + (delStart - segTimelineStart)
            });
        }
        if (delEnd < segTimelineEnd - 0.01) {
            result.push({
                start: seg.start + (delEnd - segTimelineStart),
                end: seg.end
            });
        }
    }
    return result;
}
function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0)
        return '00:00.0';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const tenths = Math.floor((sec % 1) * 10);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
}
function cloneAudioBuffer(ctx, src) {
    const copy = ctx.createBuffer(src.numberOfChannels, src.length, src.sampleRate);
    for (let ch = 0; ch < src.numberOfChannels; ch++) {
        copy.copyToChannel(src.getChannelData(ch).slice(), ch);
    }
    return copy;
}
function audioBufferToWav(buffer) {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const numFrames = buffer.length;
    const bytesPerSample = 2;
    const dataSize = numFrames * numChannels * bytesPerSample;
    const out = new ArrayBuffer(44 + dataSize);
    const view = new DataView(out);
    const writeString = (offset, str) => {
        for (let i = 0; i < str.length; i++) {
            view.setUint8(offset + i, str.charCodeAt(i));
        }
    };
    writeString(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
    view.setUint16(32, numChannels * bytesPerSample, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, dataSize, true);
    const channels = [];
    for (let ch = 0; ch < numChannels; ch++) {
        channels.push(buffer.getChannelData(ch));
    }
    let offset = 44;
    for (let i = 0; i < numFrames; i++) {
        for (let ch = 0; ch < numChannels; ch++) {
            const sample = Math.max(-1, Math.min(1, channels[ch][i]));
            view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
            offset += 2;
        }
    }
    return new Uint8Array(out);
}
export default function AudioEditorPane({ filePath, onSelectFilePath, onRequestPickFile }) {
    const [buffer, setBuffer] = useState(null);
    const [videoSegments, setVideoSegments] = useState([]);
    const [undoStack, setUndoStack] = useState([]);
    const [selectionStart, setSelectionStart] = useState(0);
    const [selectionEnd, setSelectionEnd] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [playheadSec, setPlayheadSec] = useState(0);
    const [pitchSemitones, setPitchSemitones] = useState(0);
    const [fadeDurationSec, setFadeDurationSec] = useState(2);
    const [volumePct, setVolumePct] = useState(100);
    const [busyMessage, setBusyMessage] = useState(null);
    const [statusMessage, setStatusMessage] = useState(null);
    const originalBufferRef = useRef(null);
    const originalSegmentsRef = useRef([]);
    const audioCtxRef = useRef(null);
    const sourceNodeRef = useRef(null);
    const playStartCtxTimeRef = useRef(0);
    const playStartOffsetRef = useRef(0);
    const playEndLimitRef = useRef(0);
    const rafRef = useRef(null);
    const canvasRef = useRef(null);
    const rangeBarRef = useRef(null);
    const videoRef = useRef(null);
    const dragStartSecRef = useRef(null);
    const didDragRef = useRef(false);
    const activeHandleRef = useRef(null);
    const scrubLastTimeRef = useRef(0);
    const scrubSourceRef = useRef(null);
    const isVideo = useMemo(() => isVideoFile(filePath), [filePath]);
    const getAudioContext = () => {
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
            audioCtxRef.current = new AudioContext();
        }
        return audioCtxRef.current;
    };
    const stopPlayback = () => {
        if (rafRef.current !== null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        if (sourceNodeRef.current) {
            try {
                sourceNodeRef.current.onended = null;
                sourceNodeRef.current.stop();
                sourceNodeRef.current.disconnect();
            }
            catch {
                // Ignore already stopped source
            }
            sourceNodeRef.current = null;
        }
        if (videoRef.current && !videoRef.current.paused) {
            videoRef.current.pause();
        }
        setIsPlaying(false);
    };
    useEffect(() => {
        return () => {
            stopPlayback();
            audioCtxRef.current?.close().catch(() => { });
        };
    }, []);
    // Load audio file whenever filePath changes
    useEffect(() => {
        if (!filePath)
            return;
        let canceled = false;
        const loadFile = async () => {
            stopPlayback();
            setBusyMessage('오디오 파일 불러오는 중...');
            setStatusMessage(null);
            try {
                const ctx = getAudioContext();
                let decoded;
                try {
                    const res = await fetch(toMediaUrl(filePath));
                    if (!res.ok)
                        throw new Error(`파일 읽기 실패 (${res.status})`);
                    const arrayBuffer = await res.arrayBuffer();
                    decoded = await ctx.decodeAudioData(arrayBuffer);
                }
                catch {
                    const wavBytes = await window.snagmedia.decodeMediaToWav(filePath);
                    decoded = await ctx.decodeAudioData(wavBytes.slice().buffer);
                }
                if (canceled)
                    return;
                originalBufferRef.current = cloneAudioBuffer(ctx, decoded);
                const initSegments = [{ start: 0, end: decoded.duration }];
                originalSegmentsRef.current = initSegments;
                setBuffer(decoded);
                setVideoSegments(initSegments);
                setUndoStack([]);
                setSelectionStart(0);
                setSelectionEnd(Number(decoded.duration.toFixed(2)));
                setPlayheadSec(0);
                setPitchSemitones(0);
                setVolumePct(100);
                setStatusMessage(`불러옴: ${filePath.split(/[\\/]/).pop()}`);
            }
            catch (err) {
                if (!canceled) {
                    setStatusMessage(err instanceof Error ? `불러오기 오류: ${err.message}` : '오디오 디코딩 실패');
                }
            }
            finally {
                if (!canceled)
                    setBusyMessage(null);
            }
        };
        loadFile();
        return () => {
            canceled = true;
        };
    }, [filePath]);
    // Draw waveform + selection + playhead on canvas
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        const ctx = canvas.getContext('2d');
        if (!ctx)
            return;
        const width = canvas.width;
        const height = canvas.height;
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = '#0b0d13';
        ctx.fillRect(0, 0, width, height);
        if (!buffer)
            return;
        const duration = buffer.duration || 1;
        const selX1 = Math.max(0, Math.min(width, (selectionStart / duration) * width));
        const selX2 = Math.max(0, Math.min(width, (selectionEnd / duration) * width));
        // Selection highlight
        ctx.fillStyle = 'rgba(79, 140, 255, 0.2)';
        ctx.fillRect(Math.min(selX1, selX2), 0, Math.abs(selX2 - selX1), height);
        // Center baseline
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.stroke();
        // Waveform bars
        const ch0 = buffer.getChannelData(0);
        const step = Math.max(1, Math.floor(ch0.length / width));
        const midY = height / 2;
        for (let x = 0; x < width; x++) {
            let min = 1;
            let max = -1;
            const startSample = x * step;
            for (let j = 0; j < step && startSample + j < ch0.length; j++) {
                const v = ch0[startSample + j];
                if (v < min)
                    min = v;
                if (v > max)
                    max = v;
            }
            const inSelection = x >= Math.min(selX1, selX2) && x <= Math.max(selX1, selX2);
            ctx.fillStyle = inSelection ? '#7ab0ff' : '#4b5568';
            const y1 = midY + min * (midY - 8);
            const y2 = midY + max * (midY - 8);
            ctx.fillRect(x, y1, 1, Math.max(1, y2 - y1));
        }
        // Selection boundaries
        ctx.strokeStyle = '#4f8cff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(selX1, 0);
        ctx.lineTo(selX1, height);
        ctx.moveTo(selX2, 0);
        ctx.lineTo(selX2, height);
        ctx.stroke();
        // Playhead
        const playX = Math.max(0, Math.min(width, (playheadSec / duration) * width));
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(playX, 0);
        ctx.lineTo(playX, height);
        ctx.stroke();
        // Time ruler ticks at top
        const tickCount = 6;
        ctx.fillStyle = 'rgba(230, 233, 239, 0.65)';
        ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
        for (let i = 0; i <= tickCount; i++) {
            const t = (duration * i) / tickCount;
            const tx = (i / tickCount) * width;
            const label = formatTime(t);
            const alignedX = i === 0 ? 6 : i === tickCount ? width - 46 : tx - 20;
            ctx.fillText(label, alignedX, 14);
        }
    }, [buffer, selectionStart, selectionEnd, playheadSec]);
    // Sync muted video element only when paused/scrubbing (during playback, video.play() runs natively)
    useEffect(() => {
        if (!isVideo || !videoRef.current || !buffer || isPlaying)
            return;
        const srcTime = mapTimelineToSource(playheadSec, videoSegments);
        if (Math.abs(videoRef.current.currentTime - srcTime) > 0.02) {
            videoRef.current.currentTime = srcTime;
        }
    }, [isVideo, isPlaying, playheadSec, videoSegments, buffer]);
    const playScrubSnippet = (sec) => {
        if (!buffer || isPlaying)
            return;
        const now = performance.now();
        if (now - scrubLastTimeRef.current < 75)
            return;
        scrubLastTimeRef.current = now;
        const ctx = getAudioContext();
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => { });
        }
        if (scrubSourceRef.current) {
            try {
                scrubSourceRef.current.stop();
                scrubSourceRef.current.disconnect();
            }
            catch {
                // Ignore already stopped scrub source
            }
            scrubSourceRef.current = null;
        }
        const snippetDur = 0.14;
        const startAt = Math.max(0, Math.min(buffer.duration - 0.02, sec));
        const actualDur = Math.min(snippetDur, buffer.duration - startAt);
        if (actualDur <= 0.01)
            return;
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        const t0 = ctx.currentTime;
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(1, t0 + 0.015);
        gain.gain.setValueAtTime(1, t0 + Math.max(0.015, actualDur - 0.02));
        gain.gain.linearRampToValueAtTime(0.001, t0 + actualDur);
        source.connect(gain);
        gain.connect(ctx.destination);
        source.start(t0, startAt, actualDur);
        scrubSourceRef.current = source;
    };
    const startPlayback = (startAt, endAt) => {
        if (!buffer)
            return;
        stopPlayback();
        const ctx = getAudioContext();
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => { });
        }
        const safeStart = Math.max(0, Math.min(buffer.duration - 0.01, startAt));
        const safeEnd = Math.max(safeStart + 0.01, Math.min(buffer.duration, endAt));
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        playStartCtxTimeRef.current = ctx.currentTime;
        playStartOffsetRef.current = safeStart;
        playEndLimitRef.current = safeEnd;
        source.onended = () => {
            if (sourceNodeRef.current === source) {
                stopPlayback();
                setPlayheadSec(safeStart);
            }
        };
        source.start(0, safeStart, safeEnd - safeStart);
        sourceNodeRef.current = source;
        setIsPlaying(true);
        let lastSegIndex = mapTimelineToSourceWithIndex(safeStart, videoSegments).segIndex;
        if (isVideo && videoRef.current) {
            const initMapped = mapTimelineToSourceWithIndex(safeStart, videoSegments);
            videoRef.current.currentTime = initMapped.srcTime;
            videoRef.current.play().catch(() => { });
        }
        const tick = () => {
            if (!sourceNodeRef.current)
                return;
            const elapsed = ctx.currentTime - playStartCtxTimeRef.current;
            const current = playStartOffsetRef.current + elapsed;
            if (current >= playEndLimitRef.current) {
                stopPlayback();
                setPlayheadSec(safeStart);
                return;
            }
            if (isVideo && videoRef.current) {
                const mapped = mapTimelineToSourceWithIndex(current, videoSegments);
                if (mapped.segIndex !== lastSegIndex) {
                    lastSegIndex = mapped.segIndex;
                    videoRef.current.currentTime = mapped.srcTime;
                }
                else if (Math.abs(videoRef.current.currentTime - mapped.srcTime) > 0.35) {
                    videoRef.current.currentTime = mapped.srcTime;
                }
                if (videoRef.current.paused) {
                    videoRef.current.play().catch(() => { });
                }
            }
            setPlayheadSec(current);
            rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
    };
    const commitEdit = (nextBuffer, msg, nextSegments) => {
        stopPlayback();
        if (buffer) {
            setUndoStack((prev) => [...prev.slice(-14), { buffer, segments: videoSegments }]);
        }
        setBuffer(nextBuffer);
        if (nextSegments) {
            setVideoSegments(nextSegments);
        }
        setSelectionStart(0);
        setSelectionEnd(Number(nextBuffer.duration.toFixed(2)));
        setPlayheadSec(0);
        setStatusMessage(msg);
    };
    const handleTrimSelection = () => {
        if (!buffer)
            return;
        const s = Math.min(selectionStart, selectionEnd);
        const e = Math.max(selectionStart, selectionEnd);
        if (e - s < 0.05) {
            setStatusMessage('자르기할 구간을 0.05초 이상 선택하세요.');
            return;
        }
        const ctx = getAudioContext();
        const startIdx = Math.floor(s * buffer.sampleRate);
        const endIdx = Math.min(buffer.length, Math.ceil(e * buffer.sampleRate));
        const nextLen = Math.max(1, endIdx - startIdx);
        const next = ctx.createBuffer(buffer.numberOfChannels, nextLen, buffer.sampleRate);
        for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
            const data = buffer.getChannelData(ch).subarray(startIdx, endIdx);
            next.copyToChannel(data.slice(), ch);
        }
        const nextSegs = trimVideoSegments(videoSegments, s, e);
        commitEdit(next, `앞뒤 자르기 완료 (${formatTime(s)} ~ ${formatTime(e)})`, nextSegs);
    };
    const handleDeleteSelection = () => {
        if (!buffer)
            return;
        const s = Math.min(selectionStart, selectionEnd);
        const e = Math.max(selectionStart, selectionEnd);
        const startIdx = Math.floor(s * buffer.sampleRate);
        const endIdx = Math.min(buffer.length, Math.ceil(e * buffer.sampleRate));
        const removed = endIdx - startIdx;
        if (removed <= 0 || removed >= buffer.length) {
            setStatusMessage('삭제할 수 있는 구간을 선택하세요 (전체 삭제 불가).');
            return;
        }
        const ctx = getAudioContext();
        const nextLen = buffer.length - removed;
        const next = ctx.createBuffer(buffer.numberOfChannels, nextLen, buffer.sampleRate);
        for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
            const src = buffer.getChannelData(ch);
            const out = new Float32Array(nextLen);
            out.set(src.subarray(0, startIdx), 0);
            out.set(src.subarray(endIdx), startIdx);
            next.copyToChannel(out, ch);
        }
        const nextSegs = deleteVideoSegments(videoSegments, s, e);
        commitEdit(next, `선택 구간 삭제 완료 (${formatTime(s)} ~ ${formatTime(e)})`, nextSegs);
    };
    const getTargetSampleRange = (buf) => {
        const s = Math.min(selectionStart, selectionEnd);
        const e = Math.max(selectionStart, selectionEnd);
        const isPartial = e - s >= 0.05 && (s > 0.05 || e < buf.duration - 0.05);
        if (!isPartial) {
            return { startIdx: 0, endIdx: buf.length, isPartial: false };
        }
        return {
            startIdx: Math.max(0, Math.floor(s * buf.sampleRate)),
            endIdx: Math.min(buf.length, Math.ceil(e * buf.sampleRate)),
            isPartial: true
        };
    };
    const handleFadeIn = () => {
        if (!buffer)
            return;
        const ctx = getAudioContext();
        const next = cloneAudioBuffer(ctx, buffer);
        const { startIdx, endIdx, isPartial } = getTargetSampleRange(next);
        const fadeSamples = Math.min(endIdx - startIdx, Math.floor(fadeDurationSec * next.sampleRate));
        if (fadeSamples <= 0)
            return;
        for (let ch = 0; ch < next.numberOfChannels; ch++) {
            const data = next.getChannelData(ch);
            for (let i = 0; i < fadeSamples; i++) {
                data[startIdx + i] *= i / fadeSamples;
            }
        }
        commitEdit(next, `${isPartial ? '선택 구간 ' : ''}페이드 인 (${fadeDurationSec}초) 적용`);
    };
    const handleFadeOut = () => {
        if (!buffer)
            return;
        const ctx = getAudioContext();
        const next = cloneAudioBuffer(ctx, buffer);
        const { startIdx, endIdx, isPartial } = getTargetSampleRange(next);
        const fadeSamples = Math.min(endIdx - startIdx, Math.floor(fadeDurationSec * next.sampleRate));
        if (fadeSamples <= 0)
            return;
        const fadeStart = endIdx - fadeSamples;
        for (let ch = 0; ch < next.numberOfChannels; ch++) {
            const data = next.getChannelData(ch);
            for (let i = 0; i < fadeSamples; i++) {
                data[fadeStart + i] *= 1 - i / fadeSamples;
            }
        }
        commitEdit(next, `${isPartial ? '선택 구간 ' : ''}페이드 아웃 (${fadeDurationSec}초) 적용`);
    };
    const handleApplyVolume = () => {
        if (!buffer)
            return;
        const gain = volumePct / 100;
        const ctx = getAudioContext();
        const next = cloneAudioBuffer(ctx, buffer);
        const { startIdx, endIdx, isPartial } = getTargetSampleRange(next);
        for (let ch = 0; ch < next.numberOfChannels; ch++) {
            const data = next.getChannelData(ch);
            for (let i = startIdx; i < endIdx; i++) {
                data[i] = Math.max(-1, Math.min(1, data[i] * gain));
            }
        }
        commitEdit(next, `${isPartial ? '선택 구간 ' : ''}볼륨 ${volumePct}% 적용`);
    };
    const handleApplyPitch = async () => {
        if (!buffer || pitchSemitones === 0)
            return;
        stopPlayback();
        setBusyMessage(`높낮이(${pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} 반음) 변환 중...`);
        try {
            const wavBytes = audioBufferToWav(buffer);
            const shiftedWav = await window.snagmedia.pitchShiftWav(wavBytes, buffer.sampleRate, pitchSemitones);
            const ctx = getAudioContext();
            const copyBuf = shiftedWav.slice().buffer;
            const decoded = await ctx.decodeAudioData(copyBuf);
            commitEdit(decoded, `높낮이 ${pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} 반음 적용`);
            setPitchSemitones(0);
        }
        catch (err) {
            setStatusMessage(err instanceof Error ? `높낮이 변환 실패: ${err.message}` : '높낮이 변환 실패');
        }
        finally {
            setBusyMessage(null);
        }
    };
    const handleUndo = () => {
        if (undoStack.length === 0)
            return;
        stopPlayback();
        const prev = undoStack[undoStack.length - 1];
        setUndoStack((s) => s.slice(0, -1));
        setBuffer(prev.buffer);
        setVideoSegments(prev.segments);
        setSelectionStart(0);
        setSelectionEnd(Number(prev.buffer.duration.toFixed(2)));
        setPlayheadSec(0);
        setStatusMessage('이전 단계로 되돌렸습니다.');
    };
    const handleRevertOriginal = () => {
        if (!originalBufferRef.current)
            return;
        stopPlayback();
        const ctx = getAudioContext();
        const restored = cloneAudioBuffer(ctx, originalBufferRef.current);
        setBuffer(restored);
        setVideoSegments(originalSegmentsRef.current);
        setUndoStack([]);
        setSelectionStart(0);
        setSelectionEnd(Number(restored.duration.toFixed(2)));
        setPlayheadSec(0);
        setPitchSemitones(0);
        setVolumePct(100);
        setStatusMessage('원본 상태로 복원했습니다.');
    };
    const handleExportMp3 = async () => {
        if (!buffer)
            return;
        stopPlayback();
        setBusyMessage('MP3로 저장 중...');
        try {
            const wavBytes = audioBufferToWav(buffer);
            const saved = await window.snagmedia.exportEditedMp3(wavBytes, filePath ?? undefined);
            if (saved) {
                setStatusMessage(`MP3 저장 완료: ${saved.filename}`);
            }
            else {
                setStatusMessage('MP3 저장이 취소되었습니다.');
            }
        }
        catch (err) {
            setStatusMessage(err instanceof Error ? `MP3 저장 실패: ${err.message}` : 'MP3 저장 실패');
        }
        finally {
            setBusyMessage(null);
        }
    };
    const handleExportMp4 = async () => {
        if (!buffer || !filePath || !isVideo)
            return;
        stopPlayback();
        setBusyMessage('MP4 비디오로 저장 중...');
        try {
            const wavBytes = audioBufferToWav(buffer);
            const saved = await window.snagmedia.exportEditedMp4(filePath, wavBytes, videoSegments);
            if (saved) {
                setStatusMessage(`MP4 저장 완료: ${saved.filename}`);
            }
            else {
                setStatusMessage('MP4 저장이 취소되었습니다.');
            }
        }
        catch (err) {
            setStatusMessage(err instanceof Error ? `MP4 저장 실패: ${err.message}` : 'MP4 저장 실패');
        }
        finally {
            setBusyMessage(null);
        }
    };
    const rangeClientXToSec = (clientX) => {
        const bar = rangeBarRef.current;
        if (!bar || !buffer)
            return 0;
        const rect = bar.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
        return Number((ratio * buffer.duration).toFixed(2));
    };
    const handlePickFile = async () => {
        if (onRequestPickFile) {
            onRequestPickFile();
            return;
        }
        const picked = await window.snagmedia.selectMediaFile();
        if (picked) {
            onSelectFilePath(picked);
        }
    };
    const pointerToSec = (clientX) => {
        const canvas = canvasRef.current;
        if (!canvas || !buffer)
            return 0;
        const rect = canvas.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
        return Number((ratio * buffer.duration).toFixed(2));
    };
    return (_jsxs("section", { className: "editor-pane", children: [_jsxs("div", { className: "editor-toolbar", children: [_jsxs("button", { type: "button", className: "text-btn", onClick: handlePickFile, children: [_jsx(FolderOpen, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "\uD3B8\uC9D1\uD560 \uD30C\uC77C \uC120\uD0DD" })] }), _jsx("span", { className: "editor-filename", title: filePath ?? '', children: filePath ? filePath.split(/[\\/]/).pop() : '선택된 파일 없음' }), _jsxs("div", { className: "editor-toolbar-right", children: [_jsxs("button", { type: "button", className: "text-btn", disabled: undoStack.length === 0 || Boolean(busyMessage), onClick: handleUndo, title: "\uC9C1\uC804 \uD3B8\uC9D1 \uC2E4\uD589 \uCDE8\uC18C", children: [_jsx(Undo2, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "\uC2E4\uD589 \uCDE8\uC18C" })] }), _jsxs("button", { type: "button", className: "text-btn", disabled: !buffer || Boolean(busyMessage), onClick: handleRevertOriginal, title: "\uCC98\uC74C \uBD88\uB7EC\uC628 \uC6D0\uBCF8 \uC624\uB514\uC624\uB85C \uBCF5\uC6D0", children: [_jsx(RotateCcw, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "\uC6D0\uBCF8 \uBCF5\uC6D0" })] }), _jsxs("button", { type: "button", className: "text-btn editor-save-btn", disabled: !buffer || Boolean(busyMessage), onClick: handleExportMp3, children: [_jsx(ArrowDownToLine, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "MP3\uB85C \uC800\uC7A5\uD558\uAE30" })] }), isVideo && (_jsxs("button", { type: "button", className: "text-btn editor-save-btn", disabled: !buffer || Boolean(busyMessage), onClick: handleExportMp4, children: [_jsx(Film, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "MP4\uB85C \uC800\uC7A5\uD558\uAE30" })] }))] })] }), !buffer ? (_jsxs("div", { className: "placeholder-pane", children: [_jsx(SlidersHorizontal, { size: 40, strokeWidth: 1.5, "aria-hidden": "true" }), _jsx("h2", { children: "\uC624\uB514\uC624 \u00B7 \uBE44\uB514\uC624 \uD3B8\uC9D1\uAE30" }), _jsx("p", { children: busyMessage ??
                            '상단의 [편집할 파일 선택]을 누르거나 자동 녹음이 완료되면 이곳에서 바로 편집할 수 있습니다.' })] })) : (_jsxs("div", { className: "editor-body", children: [isVideo && filePath && (_jsx("div", { className: "editor-video-preview", children: _jsx("video", { ref: videoRef, className: "editor-video-el", src: toMediaUrl(filePath), muted: true, playsInline: true }) })), _jsxs("div", { className: "editor-waveform-card", children: [_jsx("canvas", { ref: canvasRef, className: `editor-waveform-canvas ${isVideo ? 'is-compact' : ''}`, width: 1000, height: isVideo ? 84 : 160, onPointerDown: (e) => {
                                    e.currentTarget.setPointerCapture(e.pointerId);
                                    const sec = pointerToSec(e.clientX);
                                    dragStartSecRef.current = sec;
                                    didDragRef.current = false;
                                    setPlayheadSec(sec);
                                    playScrubSnippet(sec);
                                }, onPointerMove: (e) => {
                                    if (dragStartSecRef.current === null)
                                        return;
                                    const sec = pointerToSec(e.clientX);
                                    setPlayheadSec(sec);
                                    playScrubSnippet(sec);
                                    if (Math.abs(sec - dragStartSecRef.current) >= 0.05) {
                                        didDragRef.current = true;
                                        setSelectionStart(Math.min(dragStartSecRef.current, sec));
                                        setSelectionEnd(Math.max(dragStartSecRef.current, sec));
                                    }
                                }, onPointerUp: (e) => {
                                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                                        e.currentTarget.releasePointerCapture(e.pointerId);
                                    }
                                    dragStartSecRef.current = null;
                                } }), _jsxs("div", { className: "editor-range-wrap", children: [_jsxs("div", { ref: rangeBarRef, className: "editor-range-bar", onPointerMove: (e) => {
                                            if (!activeHandleRef.current || !buffer)
                                                return;
                                            const sec = rangeClientXToSec(e.clientX);
                                            if (activeHandleRef.current === 'start') {
                                                const nextStart = Math.min(sec, Math.max(0, selectionEnd - 0.05));
                                                setSelectionStart(nextStart);
                                                setPlayheadSec(nextStart);
                                                playScrubSnippet(nextStart);
                                            }
                                            else {
                                                const nextEnd = Math.max(sec, Math.min(buffer.duration, selectionStart + 0.05));
                                                setSelectionEnd(nextEnd);
                                                setPlayheadSec(nextEnd);
                                                playScrubSnippet(nextEnd);
                                            }
                                        }, onPointerUp: (e) => {
                                            if (activeHandleRef.current) {
                                                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                                                    e.currentTarget.releasePointerCapture(e.pointerId);
                                                }
                                                activeHandleRef.current = null;
                                            }
                                        }, children: [_jsx("div", { className: "editor-range-fill", style: {
                                                    left: `${(selectionStart / (buffer.duration || 1)) * 100}%`,
                                                    width: `${Math.max(0, ((selectionEnd - selectionStart) / (buffer.duration || 1)) * 100)}%`
                                                } }), _jsx("button", { type: "button", className: "editor-range-handle editor-range-handle-start", style: { left: `${(selectionStart / (buffer.duration || 1)) * 100}%` }, "aria-label": "\uC120\uD0DD \uC2DC\uC791 \uC704\uCE58 \uC870\uC808", onPointerDown: (e) => {
                                                    e.stopPropagation();
                                                    rangeBarRef.current?.setPointerCapture(e.pointerId);
                                                    activeHandleRef.current = 'start';
                                                    setPlayheadSec(selectionStart);
                                                    playScrubSnippet(selectionStart);
                                                } }), _jsx("button", { type: "button", className: "editor-range-handle editor-range-handle-end", style: { left: `${(selectionEnd / (buffer.duration || 1)) * 100}%` }, "aria-label": "\uC120\uD0DD \uB05D \uC704\uCE58 \uC870\uC808", onPointerDown: (e) => {
                                                    e.stopPropagation();
                                                    rangeBarRef.current?.setPointerCapture(e.pointerId);
                                                    activeHandleRef.current = 'end';
                                                    setPlayheadSec(selectionEnd);
                                                    playScrubSnippet(selectionEnd);
                                                } })] }), _jsxs("div", { className: "editor-range-labels", children: [_jsxs("span", { children: ["\uC120\uD0DD \uC2DC\uC791: ", formatTime(selectionStart)] }), _jsxs("span", { children: ["\uC120\uD0DD \uAE38\uC774: ", formatTime(Math.max(0, selectionEnd - selectionStart))] }), _jsxs("span", { children: ["\uC120\uD0DD \uB05D: ", formatTime(selectionEnd)] })] })] }), _jsxs("div", { className: "editor-transport", children: [_jsxs("div", { className: "editor-transport-left", children: [_jsxs("button", { type: "button", className: "text-btn", onClick: () => {
                                                    if (isPlaying) {
                                                        stopPlayback();
                                                    }
                                                    else {
                                                        startPlayback(playheadSec, buffer.duration);
                                                    }
                                                }, children: [isPlaying ? _jsx(Pause, { size: 14, "aria-hidden": "true" }) : _jsx(Play, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: isPlaying ? '정지' : '전체 재생' })] }), _jsxs("button", { type: "button", className: "text-btn", onClick: () => startPlayback(selectionStart, selectionEnd), children: [_jsx(Play, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "\uC120\uD0DD \uAD6C\uAC04 \uC7AC\uC0DD" })] }), _jsxs("span", { className: "editor-time-readout", children: [formatTime(playheadSec), " / ", formatTime(buffer.duration)] })] }), _jsxs("div", { className: "editor-selection-inputs", children: [_jsxs("label", { children: ["\uC2DC\uC791(\uCD08)", _jsx("input", { type: "number", min: 0, max: buffer.duration, step: 0.1, value: selectionStart, onChange: (e) => setSelectionStart(Math.max(0, Number(e.target.value) || 0)) })] }), _jsxs("label", { children: ["\uB05D(\uCD08)", _jsx("input", { type: "number", min: 0, max: buffer.duration, step: 0.1, value: selectionEnd, onChange: (e) => setSelectionEnd(Math.min(buffer.duration, Number(e.target.value) || 0)) })] }), _jsx("button", { type: "button", className: "mini-btn", onClick: () => {
                                                    setSelectionStart(0);
                                                    setSelectionEnd(Number(buffer.duration.toFixed(2)));
                                                }, children: "\uC804\uCCB4 \uC120\uD0DD" })] })] })] }), _jsxs("div", { className: "editor-controls-grid", children: [_jsxs("div", { className: "editor-control-card", children: [_jsx("h3", { children: "\uAD6C\uAC04 \uC790\uB974\uAE30 / \uC0AD\uC81C" }), _jsxs("p", { className: "editor-control-desc", children: ["\uD30C\uD615\uC744 \uB4DC\uB798\uADF8\uD574 \uC120\uD0DD\uD55C \uAD6C\uAC04(", formatTime(selectionStart), " ~ ", formatTime(selectionEnd), ")\uC744 \uD3B8\uC9D1\uD569\uB2C8\uB2E4."] }), _jsxs("div", { className: "editor-control-actions", children: [_jsxs("button", { type: "button", className: "text-btn", disabled: Boolean(busyMessage), onClick: handleTrimSelection, children: [_jsx(Scissors, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "\uC55E\uB4A4 \uC790\uB974\uAE30" })] }), _jsxs("button", { type: "button", className: "text-btn", disabled: Boolean(busyMessage), onClick: handleDeleteSelection, children: [_jsx(Trash2, { size: 14, "aria-hidden": "true" }), _jsx("span", { children: "\uAD6C\uAC04 \uC9C0\uC6B0\uAE30" })] })] })] }), _jsxs("div", { className: "editor-control-card", children: [_jsx("h3", { children: "\uD398\uC774\uB4DC \uC778 / \uD398\uC774\uB4DC \uC544\uC6C3" }), _jsxs("div", { className: "editor-slider-row", children: [_jsx("label", { htmlFor: "fade-duration-input", children: "\uAE38\uC774(\uCD08)" }), _jsx("input", { id: "fade-duration-input", type: "number", min: 0.2, max: 30, step: 0.2, value: fadeDurationSec, onChange: (e) => setFadeDurationSec(Math.max(0.2, Number(e.target.value) || 1)) })] }), _jsxs("div", { className: "editor-control-actions", children: [_jsx("button", { type: "button", className: "text-btn", disabled: Boolean(busyMessage), onClick: handleFadeIn, children: _jsx("span", { children: "\uD398\uC774\uB4DC \uC778" }) }), _jsx("button", { type: "button", className: "text-btn", disabled: Boolean(busyMessage), onClick: handleFadeOut, children: _jsx("span", { children: "\uD398\uC774\uB4DC \uC544\uC6C3" }) })] })] }), _jsxs("div", { className: "editor-control-card", children: [_jsx("h3", { children: "\uB192\uB0AE\uC774 \uC870\uC815 (\uBC18\uC74C)" }), _jsxs("div", { className: "editor-slider-row", children: [_jsx("input", { type: "range", "aria-label": "\uB192\uB0AE\uC774 \uBC18\uC74C", min: -12, max: 12, step: 1, value: pitchSemitones, onChange: (e) => setPitchSemitones(Number(e.target.value)) }), _jsxs("span", { className: "editor-value-badge", children: [pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones, " st"] })] }), _jsx("div", { className: "editor-control-actions", children: _jsx("button", { type: "button", className: "text-btn", disabled: pitchSemitones === 0 || Boolean(busyMessage), onClick: handleApplyPitch, children: _jsx("span", { children: "\uB192\uB0AE\uC774 \uC801\uC6A9" }) }) })] }), _jsxs("div", { className: "editor-control-card", children: [_jsx("h3", { children: "\uC18C\uB9AC \uBCFC\uB968 \uC870\uC808" }), _jsxs("div", { className: "editor-slider-row", children: [_jsx(Volume2, { size: 14, "aria-hidden": "true" }), _jsx("input", { type: "range", "aria-label": "\uC18C\uB9AC \uBCFC\uB968 \uBE44\uC728", min: 10, max: 200, step: 5, value: volumePct, onChange: (e) => setVolumePct(Number(e.target.value)) }), _jsxs("span", { className: "editor-value-badge", children: [volumePct, "%"] })] }), _jsx("div", { className: "editor-control-actions", children: _jsx("button", { type: "button", className: "text-btn", disabled: volumePct === 100 || Boolean(busyMessage), onClick: handleApplyVolume, children: _jsx("span", { children: "\uBCFC\uB968 \uC801\uC6A9" }) }) })] })] }), (busyMessage || statusMessage) && (_jsx("div", { className: "editor-status-bar", role: "status", "aria-live": "polite", children: busyMessage ?? statusMessage }))] }))] }));
}
