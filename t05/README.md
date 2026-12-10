# 과제 5 · AI 세션 인수인계

과제 4의 개선 범위는 일별 기록 CSV 다운로드 한 가지입니다. 시작 전 고정한 검사와 공통 상한은 [contract.json](contract.json)에 있습니다. 원본 과제 4의 기준 커밋은 `93a7972824b9561d1890e1c25f0561a5ffd614a7`입니다.

검사는 실제 기록과 합성 기록을 구분합니다. 공개 증거는 고정 검사, 집계, 인수인계 문서와 판단으로 구성합니다.

## 결과 확인

- 공개 비교 보고서: https://donghee3465-pixel.github.io/t04-seoul-temperature/t05/
- 대시보드와 회귀 검사: 저장소 루트에서 `node build.cjs`, `node t05/check.cjs`
- 정적 비교 보고서 재생성: `node t05/report.cjs`
- 근거: [고정 계약](contract.json) · [인수인계](HANDOFF.md) · [A 검사](evidence-a.json) · [B 검사](evidence-b.json)
