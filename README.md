# 기호원의 금융·매크로 아카이브

네이버 블로그 [blog.naver.com/khw0741](https://blog.naver.com/khw0741)에 매일 발행하는 경제·정치 뉴스 브리핑, 은행권 규제·제도 특보, 금융 개념학습을 한곳에 모은 정적 아카이브입니다.

- 사이트: <https://khw0741.github.io/>
- 피드: <https://khw0741.github.io/feed.xml>
- 원문 블로그: <https://blog.naver.com/khw0741>

## 구성

| 경로 | 설명 |
| --- | --- |
| `index.html` | 아카이브 화면 (히어로, 카테고리 필터, 검색, 카드/리스트, 본문 모달) |
| `assets/style.css` | 디자인·다크 모드·반응형 스타일 |
| `assets/app.js` | 검색·필터·정렬·모달·테마 (바닐라 JS) |
| `data/posts.json` | 글 데이터 (제목·날짜·카테고리·태그·본문 HTML·원문 URL) |
| `feed.xml` | 최근 30편 RSS 피드 |

## 원칙

- 순수 정적 파일입니다. 빌드 도구, 외부 CDN, 추적 스크립트를 쓰지 않습니다.
- 모든 글의 원문은 네이버 블로그이며, 이 사이트는 발행본을 그대로 옮겨 검색·열람을 돕습니다.
- 시장 수치와 해석은 각 글의 발행일 기준입니다.

## 갱신

`data/posts.json`에 글을 추가하고 `index.html`은 그대로 두면 됩니다. 카테고리 색상은 `assets/style.css`의 `--c-*` 변수에서 바꿉니다.
