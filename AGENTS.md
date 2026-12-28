# SnagMedia 배포 가이드

사용자가 **"배포해줘"**라고 요청하면 아래 절차를 순서대로 진행한다.

1. **타입체크 및 커밋 · 푸시**
   - `pnpm typecheck` 통과 확인
   - 변경 사항 스테이징 후 커밋 및 `origin` 푸시
2. **macOS 앱 빌드 및 `/Applications` 설치**
   - `pnpm build:native` (필요 시) 및 `pnpm dist:mac` 실행
   - `dist/mac*/SnagMedia.app`을 `/Applications/SnagMedia.app`으로 복사해 설치
3. **macOS · Windows 설치파일 생성 및 업로드**
   - `resources/bin/win32-x64/`에 `ffmpeg.exe`와 `yt-dlp.exe`가 포함되도록 확인 (`node scripts/prepare-win-bins.mjs`)
   - `imredcat/SnagMedia` GitHub Actions(`.github/workflows/release.yml`)로 macOS(`.dmg`, `.zip`)와 Windows(`.exe`) 설치파일 빌드
   - 빌드된 설치파일을 `toolsinbox/SnagMedia` GitHub Release에 업로드 (코드 커밋/푸시는 `imredcat/SnagMedia`, 설치파일 배포는 `toolsinbox/SnagMedia`)
4. **다운로드 페이지 업데이트**
   - `toolsinbox.github.io/snagmedia`에서 최신 macOS / Windows 설치파일을 다운로드할 수 있도록 링크/페이지 반영

# 다국어(i18n) 적용 규칙

새로운 기능이나 UI 요소를 추가할 때는 반드시 다국어 지원을 함께 적용한다.

- `src/renderer/src/i18n.ts`의 모든 지원 언어(`ko`, `en`, `ja`, `es`)에 동일한 키와 번역을 추가한다.
- 컴포넌트(이미지 편집기, 오디오/비디오 편집기, 모달, 툴팁, `aria-label`, 상태 메시지 포함)에 사용자 노출 문자열을 하드코딩하지 않고 `t` (`AppMessages`)를 통해 참조한다.
- 도움말(`src/renderer/src/components/HelpDialog.tsx`)에 새 기능 안내를 추가할 때도 4개 언어(`ko`, `en`, `ja`, `es`)를 모두 업데이트한다.
- 작업 완료 후 `pnpm typecheck`로 4개 언어 간 타입 일관성을 검증한다.
