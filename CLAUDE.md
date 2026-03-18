# 데일리 건강 & 습관 트래커

## 프로젝트 개요

개인적인 건강 목표(금연, 금주, 규칙적인 수면 등)를 시각적으로 관리하는 동기부여 웹 앱.
단순 일수 카운트를 넘어 스트리크, 배지, 통계 시각화로 지속적인 동기를 제공한다.

## 기술 스택

- **프론트엔드**: 순수 HTML / CSS / JavaScript (프레임워크 없음)
- **데이터 저장**: localStorage (서버 없음, 브라우저 로컬 저장)
- **알림**: 텔레그램 Bot API + cron-job.org (무료 스케줄러)
- **배포**: GitHub Pages 또는 로컬 파일 직접 실행

## 파일 구조

```
/
├── index.html      # 메인 화면
├── style.css       # 스타일 (다크모드 포함)
├── app.js          # 앱 초기화 & 라우팅
├── habits.js       # 하빗 CRUD & 스트리크 계산
├── charts.js       # 일/주/월 통계 시각화
├── notify.js       # 텔레그램 알림 설정 가이드
├── CLAUDE.md       # 이 파일
└── docs/
    └── 01-plan/
        └── features/
            └── daily-habit-tracker.plan.md
```

## 데이터 모델 (localStorage)

```json
{
  "habits": [
    {
      "id": "uuid",
      "name": "금연",
      "type": "quit-smoking | quit-drinking | sleep | custom",
      "sector": "health | sleep | custom",
      "startDate": "2026-03-17",
      "checkHistory": ["2026-03-17", "2026-03-18"],
      "streak": 2,
      "telegramConfig": {
        "botToken": "",
        "chatId": "",
        "notifyTime": "09:00"
      }
    }
  ]
}
```

## UI 구성

```
[ 헤더: 오늘 날짜 + 전체 진행 일수 ]
[ 섹터 탭: 헬스 | 수면 | 커스텀 ]
[ 하빗 카드 리스트 ]
  - 하빗명 + D-Day 카운터
  - 스트리크 프로그레스 바
  - 배지 시스템 (3일, 1주, 1개월...)
  - [오늘 체크] [진일표 보기]
[ 하단 통계: 일단위 | 주단위 | 월단위 ]
```

## 핵심 개발 원칙

1. **외부 라이브러리 최소화** — Chart.js 정도만 허용
2. **모바일 우선 반응형** — 스마트폰에서 주로 사용
3. **오프라인 동작** — 인터넷 없이도 모든 기능 작동
4. **텔레그램 알림 설정** — UI 내 설정 페이지에서 Bot Token, Chat ID 입력

## 텔레그램 알림 구성

- 사용자가 UI에서 Bot Token + Chat ID 직접 입력
- cron-job.org에서 무료 Cron Job 생성 → Telegram API 직접 호출
- 메시지 내용: 오늘의 스트리크 현황 + 동기부여 문구

## v2 예정 기능 (현재 제외)

- 절약 금액 카운터 (담배값/술값 기준)
- 건강 회복 타임라인 (혈중 일산화탄소 정상화 등 과학적 변화)
- 데이터 내보내기/가져오기
