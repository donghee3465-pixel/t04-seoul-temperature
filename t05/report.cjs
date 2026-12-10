'use strict';

const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const contract = require('./contract.json');
const a = require('./evidence-a.json');
const b = require('./evidence-b.json');
const { start, handoff, completed } = require('./publication.json');
const handoffChecks = [
  '과제 4 개선 범위와 CSV 동작 목표를 확인했습니다.',
  '고정 계약과 인수인계 기준 커밋을 확인했습니다.',
  '직렬화 코드와 고정 검사 파일을 확인했습니다.',
  '새 체크아웃에서 빌드와 검사 명령을 재실행했습니다.',
  '인수인계 시점의 3/10 PASS를 재현했습니다.',
  '남은 대시보드 연결 작업을 완료했습니다.',
  '고정 검사 10/10과 기존 fixture 9/9를 확인했습니다.'
];
if (b.handoff_sections_read !== handoffChecks.length) {
  throw new Error('B의 인수인계 확인 기록과 항목 수가 일치하지 않습니다.');
}

const repo = 'https://github.com/donghee3465-pixel/t04-seoul-temperature';
const reportUrl = 'https://donghee3465-pixel.github.io/t04-seoul-temperature/t05/';
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);
const status = (session, id) => session.results.find(item => item.id === id)?.pass === true;
const state = pass => '<span class="result ' + (pass ? 'pass">PASS' : 'fail">FAIL') + '</span>';
const commit = (sha, label) => '<a href="' + repo + '/commit/' + escape(sha) + '">' + escape(label) + '</a>';
const kst = timestamp => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'medium'
}).format(new Date(timestamp));

const events = [
  ['A 시작', a.start, start, '시작 기준'],
  ['A 종료·인수인계', a.end, handoff, '인수인계 기준'],
  ['B 시작', b.started_at, handoff, '재개 기준'],
  ['B 종료', b.completed_at, completed, '완료 소스']
];
const ordered = events.every((entry, index) => !index ||
  Date.parse(events[index - 1][1]) <= Date.parse(entry[1]));
if (!ordered) throw new Error('세션 기록의 시각 순서를 확인하세요.');
if (contract.checks.length !== 10 || b.total !== 10 || a.total !== 10) {
  throw new Error('고정 검사 수가 일치하지 않습니다.');
}

const report = `<!doctype html>
<html lang="ko">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>과제 5 | AI 세션 인수인계 검증</title>
<style>
:root{color-scheme:light;font-family:"Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif;color:#162c2c;background:#eef2ed;line-height:1.62}
*{box-sizing:border-box}body{margin:0}main{max-width:1100px;margin:auto;padding:35px 24px 64px}
a{color:#085747;font-weight:700;text-underline-offset:4px}a:focus-visible,summary:focus-visible{outline:3px solid #2b8c77;outline-offset:4px}
header{padding:30px 36px 38px;background:#103a33;color:#f9fffb;border-radius:20px;display:grid;gap:18px}
nav,.links,.totals{display:flex;flex-wrap:wrap;gap:12px}nav{font-size:.85rem;font-weight:750;letter-spacing:.02em;color:#b5e3d8}
h1,h2,p{margin:0}h1{font-size:clamp(1.9rem,5vw,3.4rem);letter-spacing:-.055em;line-height:1.2}
h2{font-size:1.3rem;letter-spacing:-.028em;margin-bottom:12px}header p{color:#d1ebe5}header a{color:#103a33}
.links a{background:#e1f4eb;padding:7px 12px;border-radius:8px;text-decoration:none}
.totals{margin-top:18px;display:grid;grid-template-columns:repeat(3,1fr)}
.stat,section{background:#fff;border:1px solid #d5e2da;border-radius:14px}
.stat{padding:15px 18px}.stat span{display:block;color:#4d625b;font-size:.84rem}.stat strong{font-size:1.6rem;color:#12483d;font-variant-numeric:tabular-nums}
section{margin-top:18px;padding:23px}section p+p{margin-top:10px}.muted{color:#536961;font-size:.91rem}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:left;font-size:.89rem}
th,td{padding:10px 9px;border-bottom:1px solid #e3ebe7;vertical-align:top}thead{background:#edf5f0;color:#304d44}
tbody tr:last-child td,tbody tr:last-child th{border:0}th[scope=row]{white-space:nowrap}
.result{display:inline-block;min-width:48px;padding:2px 6px;border-radius:999px;text-align:center;font-size:.76rem;font-weight:800;white-space:nowrap}
.pass{background:#daefe3;color:#155737}.fail{background:#ffe7d8;color:#8c3921}
ol,ul{padding-left:1.35rem;margin:8px 0 0}li+li{margin-top:6px}
details{margin-top:12px}summary{color:#085747;cursor:pointer;font-weight:700}
blockquote{margin:8px 0 0;padding:10px 12px;background:#f0f5f2;border-left:3px solid #448173}
@media(max-width:650px){main{padding:18px 12px 36px}header{padding:22px}section{padding:15px}.stat{padding:10px}.stat strong{font-size:1.2rem}.checks{min-width:550px}}
</style>
<body>
<main>
<header>
<nav aria-label="과제">과제 5 · 서울 기온 모니터링</nav>
<h1>AI 세션 인수인계 검증</h1>
<p>과제 4의 일별 기록 CSV 다운로드를 두 세션이 이어서 구현했습니다. 두 세션은 같은 10개 검사와 사용량 상한을 적용했습니다.</p>
<div class="links"><a href="../">개선된 대시보드</a><a href="#checks">검사 결과</a><a href="#reproduce">재현 절차</a>${commit(completed,'완료 소스')}</div>
</header>
<div class="totals" aria-label="결과 요약">
  <div class="stat"><span>A 인수인계 시점</span><strong>${a.passed}/10</strong></div>
  <div class="stat"><span>B 완료 시점</span><strong>${b.passed}/10</strong></div>
  <div class="stat"><span>인수인계 항목 재현</span><strong>${b.handoff_sections_read}/7</strong></div>
</div>

<section aria-labelledby="sessions">
<h2 id="sessions">블라인드 비교와 작업 순서</h2>
<p class="muted">세션 공통 상한은 ${contract.timeLimitMinutes}분·모델 작업 요청 ${contract.requestLimit}회입니다. A와 B는 순차 작업을 맡았습니다. 결과의 변화는 작업 진척을 보여 줍니다.</p>
<div class="scroll"><table>
<thead><tr><th>세션</th><th>서비스 표시 ID</th><th>모델 표시 ID</th><th>작업 요청</th><th>역할과 관찰 결과</th></tr></thead>
<tbody>
<tr><th scope="row">AI A</th><td>S-A</td><td>M-A</td><td>${a.modelRequests}회</td><td>직렬화와 고정 검사 작성, ${a.passed}/10 PASS</td></tr>
<tr><th scope="row">AI B</th><td>S-A</td><td>M-B</td><td>${b.model_task_requests}회</td><td>새 폴더에서 인수인계 재현, 대시보드 연결, ${b.passed}/10 PASS</td></tr>
</tbody>
</table></div>
<ol>${events.map(([label, time, sha, link]) => '<li><strong>' + label + '</strong> · <time datetime="' + escape(time) + '">' + kst(time) + ' KST</time> · ' + commit(sha, link) + '</li>').join('')}</ol>
<details><summary>두 세션에 동일하게 전달한 최초 요청</summary><blockquote>${escape(contract.initialRequest)}</blockquote></details>
<p><a href="contract.json">고정 검사와 사용량 상한 원본</a></p>
</section>

<section aria-labelledby="checks">
<h2 id="checks">고정 검사 10개 · B ${b.passed}/10 PASS</h2>
<p class="muted">A에서 미통과한 7개는 대시보드 연결이 필요한 검사였습니다. B는 같은 검사 파일을 실행했습니다.</p>
<div class="scroll"><table class="checks">
<thead><tr><th scope="col">검사 ID</th><th scope="col">입력</th><th scope="col">관찰 가능한 기대값</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
<tbody>${contract.checks.map(({ id, input, expected }) => '<tr><th scope="row">' + id + '</th><td>' + escape(input) + '</td><td>' + escape(expected) + '</td><td>' + state(status(a, id)) + '</td><td>' + state(status(b, id)) + '</td></tr>').join('')}</tbody>
</table></div>
<p class="muted">기존 과제 4 검사도 통과했습니다. 제공 파일 해시 17/17, fixture ${b.fixtures_passed}/9.</p>
<p>검사 결과 원본 <a href="evidence-a.json">A 실행 기록</a> · <a href="evidence-b.json">B 실행 기록</a></p>
</section>

<section aria-labelledby="handoff">
<h2 id="handoff">인수인계 문서 7개 항목</h2>
<p>AI B는 새 체크아웃에서 인수인계 커밋을 열고 아래 항목을 확인했습니다.</p>
<ol>${handoffChecks.map(item => '<li>' + escape(item) + '</li>').join('')}</ol>
<p><a href="${repo}/blob/${handoff}/t05/HANDOFF.md">인수인계 문서 원본</a></p>
</section>

<section aria-labelledby="reproduce">
<h2 id="reproduce">재현·통과 확인 4가지</h2>
<ol>
<li><strong>어디로 가나요?</strong> <a href="${reportUrl}">공개 비교 보고서</a>를 엽니다.</li>
<li><strong>무엇을 하나요?</strong> ① 보고서의 고정 검사표에서 B 결과를 확인합니다. ② 개선된 대시보드에서 ‘장애 재현’ → ‘정상 2일 재생’을 선택합니다. ③ ‘CSV 다운로드’를 눌러 파일을 엽니다.</li>
<li><strong>무엇이 보이면 통과인가요?</strong> 보고서에 B 10/10 PASS와 인수인계 재현 7/7이 표시되고, 합성 CSV에 120·105 pt 기록 두 행이 최신 날짜순으로 나옵니다.</li>
<li><strong>안 될 때 무엇이 보이나요?</strong> 실패한 검사가 있으면 해당 ID에 FAIL이 표시됩니다. ‘초기화’를 누르면 저장 기록이 0건이 되고 CSV 버튼이 비활성화됩니다. 응답 지연만 재생하면 CSV에는 105 pt 기록 한 행이 남습니다.</li>
</ol>
<p class="muted">소스에서 재실행하려면 Node.js 22 이상으로 저장소 루트에서 <code>node build.cjs</code>, <code>node t05/check.cjs</code>를 차례로 실행합니다.</p>
</section>

<section aria-labelledby="judgment">
<h2 id="judgment">도구 선택 기준</h2>
<p>이번 작업처럼 재개가 중요한 경우, 세션이 문서만 읽고 같은 검사 명령을 실행할 수 있는지와 결과가 커밋으로 재현되는지를 선택 기준으로 삼습니다. A의 역할은 검사·구현 초안 작성이고 B의 역할은 새 환경에서의 재개·통합 검증입니다.</p>
<h2 style="margin-top:18px">AI와 내 판단 · 제출용 초안</h2>
<ul>
<li>AI에게 맡긴 일 — 고정 검사 작성, CSV 기능 구현, 새 세션 검증과 공개 보고서 배포를 맡겼습니다.</li>
<li>내가 판단한 일 — 과제 4의 개선 범위를 일별 기록 CSV 저장 한 가지로 좁히고, 두 세션이 동일한 검사로 이어서 작업하도록 기준을 정했습니다.</li>
<li>AI 말을 안 들은 일 — 별도로 제외한 제안이 없다면, 같은 10개 검사를 다시 실행해 결과를 확인한 뒤 구현을 적용했다고 적습니다.</li>
</ul>
</section>
</main>
</body>
</html>
`;
writeFileSync(join(__dirname, 'index.html'), report);
