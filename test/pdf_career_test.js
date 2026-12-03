// 합성 데이터(개인정보 없음)로 PDF 표 해석과 총경력/부장/학교폭력 계산을 검증합니다.
const PC = require('../public/js/pdf-career.js');
const CC = require('../public/js/calc.js');
const it = (str, x, y, w) => ({ str, x, y, w: w || str.length * 6 });
const page = { items: [
  it('홍길동', 50, 800), it('(', 90, 800), it('40', 100, 800), it('세', 115, 800), it(')', 125, 800),
  it('주민등록번호', 300, 800), it('000000-0000000', 360, 800),                      // 읽지 않아야 함
  it('12. 가산점', 49, 700), it('영', 112, 690), it('역', 135, 690), it('연도', 259, 690),
  it('2023.03.01 ~', 238, 660, 64), it('학교폭력예방및기여(공통)', 70, 653, 118), it('담임', 486, 653), it('2024.02.29', 243, 646, 53),
  it('2022.03.01 ~', 238, 620, 64), it('연구・시범학교(공통)', 80, 613, 90), it('학교폭력예방및기여', 450, 613, 90), it('2023.02.28', 243, 606, 53),
  it('16. 경', 49, 500), it('력', 88, 500), it('기 간', 72, 490), it('임용구분', 154, 490),
  it('2020.03.01 ~', 58, 470, 64), it('일반공채(일반)', 136, 470), it('초등학교교사', 218, 470),
  it('2023.03.01 ~', 58, 440, 64), it('부장교사(교사(초', 218, 433), it('2024.02.29', 64, 426, 53),
  it('2024.03.01 ~', 58, 400, 64), it('7호:육아휴직(첫', 136, 393), it('2024.08.31', 64, 386, 53), it('째)', 136, 380),
  it('2024.09.01 ~', 58, 360, 64), it('휴직복직', 136, 353), it('2024.09.01', 64, 346, 53),
  it('17. 보충기재', 49, 300), it('2011.01.01 ~', 58, 270, 64), it('부장', 218, 263), it('2011.12.31', 64, 256, 53),   // 다른 항목: 무시
  it('1 / 1', 280, 56), it('기관/2026.11.23 13:55/10.0.0.1/홍길동', 392, 13)
] };
const r = PC.parsePages([page]);
const fail = (m, ...a) => { console.log('FAIL', m, ...a); process.exitCode = 1; };
if (r.name !== '홍길동') fail('name', r.name);
const kinds = r.records.map(x => x.k + x.s + '~' + (x.e || '')).join(' ');
const expect = 'V2023-03-01~2024-02-29 S2020-03-01~ B2023-03-01~2024-02-29 L2024-03-01~2024-08-31 S2024-09-01~2024-09-01 R2022-03-01~2023-02-28';
// 정렬 순서는 달라도 되므로 집합으로 비교
const got = r.records.map(x => x.k + x.s + '~' + (x.e || '')).sort().join(' ');
if (got !== expect.split(' ').sort().join(' ')) fail('records', kinds);
const c = PC.compute(r.records, '2025-03-31', CC);
const f = v => v.sum.years + 'y' + v.sum.months + 'm' + v.sum.days + 'd/' + v.rec.years + 'y' + v.rec.months + 'm';
if (f(c.total) !== '4y7m0d/4y7m') fail('total', f(c.total));
if (f(c.buzang) !== '1y0m0d/1y0m') fail('buzang', f(c.buzang));
if (f(c.violence) !== '1y0m0d/1y0m') fail('violence', f(c.violence));
// 반영 해제: 휴직 기록을 끄면 근무로 간주 → 2020.03.01~2025.03.31
const r2 = r.records.map(x => Object.assign({}, x, { x: x.k === 'L' ? 1 : 0 }));
if (f(PC.compute(r2, '2025-03-31', CC).total) !== '5y1m0d/5y1m') fail('leave off', f(PC.compute(r2, '2025-03-31', CC).total));
console.log(process.exitCode ? 'pdf_career tests FAILED' : 'pdf_career tests ok');

// 모아찍기(2쪽): 위 세로 쪽을 0.707배로 줄여 가로 A4(841×595) 오른쪽 절반에 두고, 왼쪽 절반에는 같은 높이에 다른 글자를 둠
{
  const s = 595 / 842, W = 841;
  const right = page.items.map(i => ({ str: i.str, x: W / 2 + i.x * s, y: i.y * s, w: i.w * s }));
  const left = page.items.map(i => ({ str: '앞쪽 내용', x: i.x * s, y: i.y * s, w: 30 }));
  const split = PC.splitTwoUp({ items: left.concat(right), w: W, h: 595 });
  if (split.length !== 2) fail('2쪽 나누기', split.length);
  const r2 = PC.parsePages(split);
  const key = x => x.records.map(q => q.k + q.s + (q.e || '')).sort().join(',');
  if (key(r2) !== key(r)) fail('모아찍기 결과가 세로 쪽과 다름', key(r2), key(r));
  if (PC.splitTwoUp({ items: page.items, w: 595, h: 842 }).length !== 1) fail('세로 쪽은 나누지 않아야 함');
  if (!process.exitCode) console.log('OK 모아찍기(2쪽) 분리');
}

// 임용구분이 두 줄로 나뉜 휴직(‘11호:노조전임휴’ / ‘직’) 사이에 다른 칸 글자가 끼어도 휴직으로 분류
{
  const pg = { items: [
    it('16. 경', 49, 500), it('력', 88, 500), it('기 간', 72, 490), it('임용구분', 154, 490), it('직 급(직위)', 240, 490), it('부', 344, 490), it('발', 471, 490),
    it('2026.03.01 ~', 58, 470, 64), it('11호:노조전임휴', 136, 463), it('초등학교교사(교', 240, 463), it('2026.08.31', 64, 456, 53), it('직', 136, 449), it('사(초등))', 240, 449)
  ] };
  const q = PC.parsePages([pg]).records;
  if (!(q.length === 1 && q[0].k === 'L')) fail('두 줄 임용구분 휴직', JSON.stringify(q));
  if (PC.typeName('11호:육아휴직(첫째)') !== '육아휴직' || !PC.typeKnown('노조전임휴직') || PC.typeKnown('특수임무배치')) fail('typeName/typeKnown');
  if (!process.exitCode) console.log('OK 두 줄 임용구분·유형 판별');
}

// 20. 임용전 경력 → P 기록(근무처·직위)
{
  const pg = { items: [
    it('20. 임용전 경력', 49, 500),
    it('2015.03.01 ~ 2015.04.30', 58, 470, 120), it('목포옥암초등학교', 190, 470), it('국/공립학교', 290, 470), it('기간제교사', 360, 470), it('기간제교사', 430, 470), it('비공무원', 500, 470),
    it('2012.03.01 ~ 2014.02.28', 58, 450, 120), it('해제초등학교', 190, 450), it('국/공립학교', 290, 450), it('교사', 360, 450), it('교사', 430, 450), it('공무원', 500, 450)
  ] };
  const q = PC.parsePages([pg]).records.filter(r => r.k === 'P');
  if (!(q.length === 2 && q[0].d === '목포옥암초등학교' && q[0].t === '기간제교사' && q[1].t === '교사' && q[1].s === '2012-03-01')) fail('임용전 경력', JSON.stringify(q));
  const c = PC.compute(q, '2026-12-03', require('../public/js/calc.js'));
  if (!(c.pre.sum.years === 2 && c.pre.sum.months === 2)) fail('임용전 합계', JSON.stringify(c.pre.sum));
  if (!process.exitCode) console.log('OK 임용전 경력');
}
