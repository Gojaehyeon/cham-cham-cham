# 참참참 — 웹캠 대결 게임

> 📚 **패스트캠퍼스(FastCampus) 강의자료입니다.**
> 본 저장소는 패스트캠퍼스 강의 실습용으로 제작된 예제 코드입니다.

웹캠으로 **얼굴과 손의 방향**을 인식해 승패를 가르는 참참참 게임 웹 프로그램입니다.
별도 빌드 없이 브라우저에서 바로 실행됩니다.

## 기술 스택

- 바닐라 JavaScript (ES Modules)
- [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe) — FaceLandmarker(고개 방향) + HandLandmarker(손날 방향)

## 게임 규칙

`3·2·1` 카운트다운과 함께 "참 참 참"이 표시되고, **세 번째 박(1)** 에서 상대가 좌/우 방향을 공개합니다.
같은 순간 웹캠이 플레이어의 방향을 확정합니다.

| 모드 | 플레이어 | 같은 방향 | 다른 방향 |
|------|----------|-----------|-----------|
| 공격 | 손날로 지목 | **승리** | 패배 |
| 수비 | 고개 돌림 | 패배 | **승리** |

## 실행 방법

웹캠 권한이 필요하므로 `localhost` 또는 `https` 환경에서 실행하세요.

```bash
python3 -m http.server 8123
# 브라우저에서 http://localhost:8123
```

## 이미지 자산

`assets/` 폴더에 캐릭터 이미지를 넣습니다. 자세한 파일명은 [assets/README.md](assets/README.md) 참고.
왼쪽 방향 이미지(`face_left.png`, `hand_left.png`)는 오른쪽 이미지를 좌우대칭해 생성합니다.
