# 브리핑 뷰어

전체 화면에서 브리핑을 페이지로 넘기며 읽습니다. 이 저장소에는 브리핑 내용이 없습니다. 읽을 파일은 브라우저에서 직접 엽니다. 파일은 이 페이지 안에만 있고, 앱이 서버로 보내지 않습니다.

## 실행

```bash
npm install
npm run dev
```

브라우저에서 **브리핑 열기**를 누릅니다. 빌드 확인은 `npm run build` 입니다.

## 여는 파일

JSON 하나를 열거나, 이미지·영상·HTML 파일을 여러 장 고릅니다. 이미지만 고르면 파일 이름 순으로 페이지가 됩니다.

JSON은 `pages` 배열입니다. 비어 있는 값도 허용합니다.

| 필드 | 의미 |
| --- | --- |
| `title` | 화면 위 제목 |
| `pages` | 페이지 목록 |
| `pages[].type` | `image`, `text`, `video`, `youtube`, `html` |
| `pages[].src` | `image`와 `video`의 주소. 함께 고른 파일 이름도 됩니다. |
| `pages[].text` | `text` 페이지 본문 |
| `pages[].html` | `html` 페이지 본문. 격리된 프레임에서만 표시합니다. |
| `pages[].videoId` | `youtube` 페이지의 영상 id |
| `pages[].caption` | 페이지 아래 한 줄 |

`slides`와 `sourceUrl` 이름도 같은 페이지로 읽습니다. 브리핑이 여러 개면 `issues` 배열에 같은 모양을 넣습니다. 목록에서 고릅니다.

원격 주소는 `http`와 `https`만 엽니다. `html` 본문은 스크립트가 없는 프레임에서 표시합니다.

## 라이선스

MIT. [LICENSE](LICENSE)를 봅니다.
