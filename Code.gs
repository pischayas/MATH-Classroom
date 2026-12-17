// ห้องเรียนออนไลน์ v3 — ล็อกอินด้วยรหัสผ่าน + ตรวจสิทธิ์ฝั่งเซิร์ฟเวอร์
const TEACHER_CODE = 'CHANGE-ME'; // รหัสลับสำหรับสมัครบัญชีครู — เปลี่ยนก่อนใช้งานจริง!
const ALLOW_STUDENT_SIGNUP = false; // false = นักเรียนสมัครเองไม่ได้ ครูเป็นผู้เพิ่มรายชื่อ
const SS_ID = ''; // ว่าง = ใช้ Spreadsheet ที่ผูกกับสคริปต์
const T = {
  classes: ['id', 'name', 'code', 'teacher', 'color', 'icon', 'arch'], // arch = 1 เมื่อเก็บเข้าคลัง (จบภาคเรียน)
  members: ['id', 'cls', 'name', 'team'], // team = สีทีม (red/blue/green/yellow/purple/orange)
  asgs:    ['id', 'cls', 'title', 'desc', 'due', 'max', 'mode', 'furl', 'fname', 'quiz', 'qopt', 'show'], // show = วันเวลาที่นักเรียนเริ่มเห็นงาน (yyyy-MM-ddTHH:mm เวลาไทย, ว่าง = ทันที) · qopt = JSON {t:นาที, s:สลับข้อ, p:โหมดฝึก} mode: late = รับงานช้าได้(ติดป้ายส่งช้า), hard = ปิดรับหลังกำหนด; quiz = JSON ข้อสอบปรนัย
  subs:    ['id', 'asg', 'name', 'text', 'at', 'score', 'fb', 'fname', 'furl', 'rx', 'rfurl', 'rfname', 'files', 'ret', 'retfb'], // ret = 1 เมื่อครูส่งงานกลับให้แก้ไข, retfb = เหตุผลที่ส่งกลับ · rx = รีแอคชันจากครู, rfurl/rfname = ใบตรวจที่ครูเขียนบนงาน (PDF), files = รายการเอกสารที่ส่ง (JSON [{n:ชื่อ,u:ลิงก์,s:ขนาด}]) fname/furl = ไฟล์แรก (เข้ากันได้กับรุ่นเก่า)
  ann:     ['id', 'cls', 'text', 'at'], // ประกาศในห้อง
  daily:   ['id', 'cls', 'date', 'q', 'ans', 'time', 'gid'], // โจทย์ท้าทายประจำวัน (ans คั่นหลายคำตอบด้วย |, time = เวลาเปิดโจทย์ HH:MM, gid = กลุ่มที่โพสต์พร้อมกันหลายห้อง)
  dans:    ['id', 'daily', 'name', 'ok', 'at', 'a'], // ประวัติการตอบโจทย์ประจำวัน (a = คำตอบที่นักเรียนพิมพ์ ใช้สรุปคำตอบผิดที่พบบ่อย)
  qna:     ['id', 'asg', 'name', 'text', 'at', 'reply', 'rat'], // ถาม-ตอบในแต่ละงาน (rat = เวลาที่ครูตอบ)
  qstart:  ['id', 'asg', 'name', 'at'], // เวลาเริ่มทำแบบทดสอบจับเวลา
  shop:    ['id', 'name', 'item', 'cost', 'at'], // ประวัติซื้อของตกแต่งด้วยเหรียญ
  exams:   ['id', 'cls', 'title', 'date', 'max', 'inc', 'stat', 'note', 'pub', 'pubat'], // การสอบกระดาษ: inc=N ไม่รวมในสรุปคะแนน, stat=Y แสดงค่าเฉลี่ยห้องให้นักเรียนเห็น, pub=Y ประกาศผลแล้ว
  escores: ['id', 'exam', 'name', 'score', 'st', 'cmt', 'at'], // คะแนนสอบรายคน: st=absent ขาดสอบ
  users:   ['name', 'role', 'salt', 'hash', 'sid', 'pw', 'chg', 'av', 'streak', 'last', 'best', 'deco', 'fbk'] // deco = JSON ของที่ใส่อยู่ {frame,title,theme}; av = อวตาร, streak/last/best = วันติดต่อกัน; chg = Y เมื่อนักเรียนเปลี่ยนรหัสเองแล้ว; sid = รหัสนักเรียน (ใช้ล็อกอินแทนชื่อได้), pw = รหัสผ่านเริ่มต้นที่ระบบ/ครูตั้งให้ (เข้ารหัสด้วยกุญแจลับ ครูเปิดดูได้)
};

const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
// เทียบชื่อแบบทนต่อช่องว่าง/อักขระซ่อน/รูปแบบ Unicode
const nm = s => String(s == null ? '' : s).normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toLowerCase();
const nowBKK = () => Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm");
// ผลแบบทดสอบที่ครูตั้งให้ซ่อน: qopt.r = 'due' (เปิดหลังวันกำหนดส่ง) หรือ 'man' (เปิดเมื่อครูกด qopt.rel = 1) · เปิดแล้วนักเรียนเห็นเฉลยด้วย
const resHid = a => { const qo = jparse(a.qopt) || {}; if (qo.p || !a.quiz) return false; if (qo.r === 'due') return a.due ? todayBKK() <= String(a.due).slice(0, 10) : !qo.rel; if (qo.r === 'man') return !qo.rel; return false; };
const keyOn = a => { const qo = jparse(a.qopt) || {}; return !qo.p && (qo.r === 'due' || qo.r === 'man') && !resHid(a); };
const hidA = a => !!(a.show && String(a.show) > nowBKK()); // งานที่ตั้งเวลาเผยแพร่ไว้และยังไม่ถึงเวลา
const todayBKK = () => Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
const jparse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
const addDays = (d, n) => { const x = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const AVT = ['🙂', '😎', '🐱', '🐶', '🦊', '🐼', '🐯', '🦁', '🐙', '🦄', '🐲', '🚀', '👑', '🌈', '💎'];
const REACTS = ['👏', '🌟', '💪', '🎯', '💖', '🚀', '🔥'];
const TEAMS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];
const cleanRx = s => Array.from(String(s || '')).filter((c, i, a) => REACTS.indexOf(c) >= 0 && a.indexOf(c) === i).slice(0, 3).join('');
const normAns = s => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, '').replace(/,/g, '');
const numVal = s => { const t = normAns(s), m = t.match(/^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/); if (m) return Number(m[1]) / Number(m[2]); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
const qOk = (q, x) => (q.t === 's' || q.t === 'b' ? checkAns(x, q.a) : Number(x) === Number(q.ans)); // ปรนัย · เติมคำตอบสั้น · ช่องบนใบงาน (t:'b')
// เติมคำในช่องว่าง (t:'c'): ตรวจทีละช่อง ได้คะแนนตามจำนวนช่องที่ถูก · ข้ออื่นข้อละ 1
const qPts = (q, x) => (q.t === 'c' ? (q.a || []).map((k, i) => (checkAns((Array.isArray(x) ? x : [])[i], k) ? 1 : 0)) : (qOk(q, x) ? 1 : 0));
const qW = q => (q.t === 'c' ? (q.a || []).length : 1), rSum = r => r.reduce((p, x) => p + (Array.isArray(x) ? x.reduce((a, b) => a + b, 0) : x), 0);
const qKeyS = q => (q.t === 'c' ? (q.a || []).map(k => String(k).split('|')[0]) : q.t === 's' || q.t === 'b' ? String(q.a || '').split('|')[0] : q.ans);
const cleanAns = x => (Array.isArray(x) ? x.slice(0, 30).map(v => String(v == null ? '' : v).slice(0, 100)) : typeof x === 'string' ? x.slice(0, 200) : x);
const checkAns = (a, key) => String(key || '').split('|').some(k => { const x = normAns(a), y = normAns(k); if (!y) return false; if (x === y) return true; const nx = numVal(a), ny = numVal(k); return nx !== null && ny !== null && Math.abs(nx - ny) < 1e-9; });
const nmx = s => nm(s).replace(/\s+/g, ' '); // ชื่อแบบเทียบได้: ไม่สนช่องว่างซ้ำ/ตัวพิมพ์/รูปแบบ Unicode
const pad5 = n => ('00000' + n).slice(-5);
const hhmmBKK = () => Utilities.formatDate(new Date(), 'Asia/Bangkok', 'HH:mm');
const hmsBKK = () => Utilities.formatDate(new Date(), 'Asia/Bangkok', 'HH:mm:ss');
// ---------- ร้านของตกแต่ง (ใช้เหรียญ) ----------
const SHOP = [
  // กรอบอวตาร
  { id: 'f_pink', t: 'frame', n: 'กรอบชมพู', c: 40 }, { id: 'f_leaf', t: 'frame', n: 'กรอบใบไม้', c: 50 }, { id: 'f_gold', t: 'frame', n: 'กรอบทอง', c: 60 }, { id: 'f_ice', t: 'frame', n: 'กรอบน้ำแข็ง', c: 80 },
  { id: 'f_neon', t: 'frame', n: 'กรอบนีออน', c: 90 }, { id: 'f_sparkle', t: 'frame', n: 'กรอบประกาย', c: 110 }, { id: 'f_rainbow', t: 'frame', n: 'กรอบรุ้ง', c: 120 },
  { id: 'f_lava', t: 'frame', n: 'กรอบลาวา', c: 150 }, { id: 'f_fire', t: 'frame', n: 'กรอบไฟ', c: 180 }, { id: 'f_cosmic', t: 'frame', n: 'กรอบจักรวาล', c: 250 }, { id: 'f_diamond', t: 'frame', n: 'กรอบเพชร', c: 300 },
  // ฉายา
  { id: 't_solver', t: 'title', n: 'ผู้พิชิตโจทย์', c: 50 }, { id: 't_rising', t: 'title', n: 'ดาวรุ่ง', c: 60 }, { id: 't_asker', t: 'title', n: 'นักตั้งคำถาม', c: 70 },
  { id: 't_calc', t: 'title', n: 'จอมคำนวณ', c: 80 }, { id: 't_fighter', t: 'title', n: 'นักสู้ไม่ถอย', c: 80 }, { id: 't_detective', t: 'title', n: 'นักสืบเลข', c: 90 },
  { id: 't_diligent', t: 'title', n: 'จอมขยัน', c: 100 }, { id: 't_equation', t: 'title', n: 'เจ้าแห่งสมการ', c: 130 }, { id: 't_star', t: 'title', n: 'ดาวเด่นประจำห้อง', c: 160 },
  { id: 't_king', t: 'title', n: 'ราชาเลขคณิต', c: 200 }, { id: 't_legend', t: 'title', n: 'ตำนานห้องเรียน', c: 300 },
  // ธีมหน้าโปรไฟล์
  { id: 'th_ocean', t: 'theme', n: 'ธีมทะเล', c: 70 }, { id: 'th_sunset', t: 'theme', n: 'ธีมพระอาทิตย์ตก', c: 70 }, { id: 'th_forest', t: 'theme', n: 'ธีมป่าเขียว', c: 70 },
  { id: 'th_sakura', t: 'theme', n: 'ธีมซากุระ', c: 90 }, { id: 'th_candy', t: 'theme', n: 'ธีมลูกกวาด', c: 100 }, { id: 'th_ice', t: 'theme', n: 'ธีมน้ำแข็ง', c: 110 },
  { id: 'th_galaxy', t: 'theme', n: 'ธีมกาแล็กซี', c: 150 }, { id: 'th_aurora', t: 'theme', n: 'ธีมแสงเหนือ', c: 200 }, { id: 'th_gold', t: 'theme', n: 'ธีมทองคำ', c: 250 },
  // เอฟเฟกต์ฉลอง (ตอนส่งงาน/ตอบถูก/ได้คะแนนเต็ม)
  { id: 'fx_stars', t: 'fx', n: 'ฝนดาว', c: 60, e: '⭐' }, { id: 'fx_hearts', t: 'fx', n: 'ฝนหัวใจ', c: 80, e: '💖' }, { id: 'fx_snow', t: 'fx', n: 'หิมะตก', c: 100, e: '❄️' },
  { id: 'fx_coins', t: 'fx', n: 'ฝนเหรียญทอง', c: 130, e: '🪙' }, { id: 'fx_fire', t: 'fx', n: 'พลุไฟ', c: 160, e: '🔥' }, { id: 'fx_music', t: 'fx', n: 'โน้ตดนตรี', c: 180, e: '🎵' },
  // สัตว์เลี้ยงข้างอวตาร
  { id: 'p_chick', t: 'pet', n: 'ลูกเจี๊ยบ', c: 90, e: '🐥' }, { id: 'p_cat', t: 'pet', n: 'แมวเหมียว', c: 120, e: '🐈' }, { id: 'p_dog', t: 'pet', n: 'ลูกหมา', c: 120, e: '🐕' },
  { id: 'p_bunny', t: 'pet', n: 'กระต่ายน้อย', c: 140, e: '🐇' }, { id: 'p_butterfly', t: 'pet', n: 'ผีเสื้อ', c: 160, e: '🦋' }, { id: 'p_dragon', t: 'pet', n: 'มังกรจิ๋ว', c: 300, e: '🐉' }, { id: 'p_phoenix', t: 'pet', n: 'หงส์ไฟ', c: 350, e: '🦅' },
  // สีชื่อ
  { id: 'nm_blue', t: 'name', n: 'ชื่อสีฟ้า', c: 60 }, { id: 'nm_gold', t: 'name', n: 'ชื่อสีทอง', c: 100 }, { id: 'nm_fire', t: 'name', n: 'ชื่อสีไฟ', c: 140 },
  { id: 'nm_ice', t: 'name', n: 'ชื่อสีน้ำแข็ง', c: 140 }, { id: 'nm_rainbow', t: 'name', n: 'ชื่อสีรุ้ง', c: 220 },
  // ของแต่งอวตารออกแบบเอง (sl: a = หมวก/ที่คาดผม, x = แว่น · k = ลำดับชิ้นในตัวสร้างอวตาร)
  { id: 'ac_party', t: 'acc', n: 'หมวกปาร์ตี้', c: 60, sl: 'a', k: 11 }, { id: 'ac_flower', t: 'acc', n: 'มงกุฎดอกไม้', c: 70, sl: 'a', k: 4 }, { id: 'ac_cat', t: 'acc', n: 'หูแมว', c: 80, sl: 'a', k: 8 },
  { id: 'ac_phones', t: 'acc', n: 'หูฟัง', c: 100, sl: 'a', k: 10 }, { id: 'ac_grad', t: 'acc', n: 'หมวกบัณฑิต', c: 120, sl: 'a', k: 7 }, { id: 'ac_wizard', t: 'acc', n: 'หมวกพ่อมด', c: 150, sl: 'a', k: 6 },
  { id: 'ac_halo', t: 'acc', n: 'วงแหวนนางฟ้า', c: 180, sl: 'a', k: 9 }, { id: 'ac_crown', t: 'acc', n: 'มงกุฎทอง', c: 220, sl: 'a', k: 5 },
  { id: 'ac_sun', t: 'acc', n: 'แว่นกันแดด', c: 70, sl: 'x', k: 3 }, { id: 'ac_star', t: 'acc', n: 'แว่นดาว', c: 110, sl: 'x', k: 4 }, { id: 'ac_heart', t: 'acc', n: 'แว่นหัวใจ', c: 110, sl: 'x', k: 5 },
  // อวตารพิเศษ
  { id: 'a_dino', t: 'avatar', n: 'ไดโนเสาร์', c: 80, e: '🦖' }, { id: 'a_whale', t: 'avatar', n: 'วาฬ', c: 80, e: '🐳' }, { id: 'a_owl', t: 'avatar', n: 'นกฮูก', c: 100, e: '🦉' },
  { id: 'a_frog', t: 'avatar', n: 'กบ', c: 100, e: '🐸' }, { id: 'a_robot', t: 'avatar', n: 'หุ่นยนต์', c: 150, e: '🤖' }, { id: 'a_alien', t: 'avatar', n: 'เอเลี่ยน', c: 150, e: '👾' },
  { id: 'a_wizard', t: 'avatar', n: 'พ่อมด', c: 180, e: '🧙' }, { id: 'a_ninja', t: 'avatar', n: 'นินจา', c: 180, e: '🥷' }, { id: 'a_shark', t: 'avatar', n: 'ฉลาม', c: 200, e: '🦈' },
  { id: 'a_wolf', t: 'avatar', n: 'หมาป่า', c: 220, e: '🐺' }, { id: 'a_fairy', t: 'avatar', n: 'นางฟ้า', c: 250, e: '🧚' }, { id: 'a_prince', t: 'avatar', n: 'เจ้าชาย', c: 300, e: '🤴' }
];
const shopItem = id => SHOP.filter(x => x.id === String(id))[0];
// เหรียญที่ได้ = กติกาเดียวกับส่วนหลักของ XP (ส่งงาน +10, ตรงเวลา +5, คะแนน 0-20, เต็ม +10, รีแอคชัน +2, โจทย์ประจำวัน +15, สตรีคสูงสุด x3) คิดที่เซิร์ฟเวอร์เพื่อกันแก้ตัวเลข
function coinsEarned(name, best) {
  const A = rows('asgs'), S = rows('subs'), D = rows('daily'), Dn = rows('dans'), aMap = {};
  A.forEach(a => { aMap[a.id] = a; });
  let c = 0;
  S.filter(s => s.name === name && aMap[s.asg] && !((jparse(aMap[s.asg].qopt) || {}).p)).forEach(s => {
    const a = aMap[s.asg]; c += 10;
    if (!a.due || String(s.at).slice(0, 10) <= a.due) c += 5;
    if (s.score !== '' && s.score != null && Number(a.max) > 0) { const f = Number(s.score) / Number(a.max); c += Math.round(f * 20) + (f >= 1 ? 10 : 0); }
    c += 2 * Array.from(String(s.rx || '')).length;
  });
  const grp = {};
  Dn.filter(x => x.name === name && String(x.ok) === '1').forEach(x => { const d = D.filter(r => String(r.id) === String(x.daily))[0]; grp[d ? (d.gid || 'i' + d.id) : 'x' + x.daily] = 1; });
  return c + 15 * Object.keys(grp).length + 3 * (Number(best) || 0);
}
// XP และเหรียญรางวัล คิดที่เซิร์ฟเวอร์จากประวัติทั้งหมด → ทุกเครื่องเห็นเลเวลเท่ากัน (กติกาต้องตรงกับ xpCalc/badges/weekMissions ใน index.html)
function xpInfo(name, ids, best) {
  const now = todayBKK(), isP = a => !!((jparse(a.qopt) || {}).p), due = a => String(a.due || '').slice(0, 10), day = s => String(s.at || '').slice(0, 10);
  const AS = rows('asgs').filter(a => ids.indexOf(a.cls) >= 0 && !isP(a) && !hidA(a)), aMap = {};
  AS.forEach(a => { aMap[a.id] = a; });
  const mineAll = rows('subs').filter(s => s.name === name), on = mineAll.filter(s => aMap[s.asg]).map(s => ({ s: s, a: aMap[s.asg] }));
  const hasSc = s => s.score !== '' && s.score != null, late = x => !!(due(x.a) && x.s.at && day(x.s) > due(x.a)), frac = x => Number(x.s.score) / Number(x.a.max);
  let xp = 0;
  on.forEach(x => { xp += 10; if (!late(x)) xp += 5; if (hasSc(x.s) && Number(x.a.max) > 0) { const f = frac(x); xp += Math.round(f * 20) + (f >= 1 ? 10 : 0); } xp += 2 * Array.from(String(x.s.rx || '')).length; });
  const DA = rows('daily'), dMap = {}; DA.forEach(d => { dMap[String(d.id)] = d; });
  const okA = rows('dans').filter(x => x.name === name && String(x.ok) === '1'), grp = {}, okId = {};
  okA.forEach(x => { const d = dMap[String(x.daily)]; grp[d ? (d.gid || 'i' + d.id) : 'x' + x.daily] = 1; okId[String(x.daily)] = 1; });
  xp += 15 * Object.keys(grp).length;
  // เหรียญรางวัล 9 แบบ (ลำดับเดียวกับ badges() ในหน้าเว็บ)
  const ontime = on.filter(x => !late(x)), seq = on.slice().sort((p, q) => due(p.a).localeCompare(due(q.a))).map(x => !late(x));
  let bst = 0, cur = 0; seq.forEach(t => { cur = t ? cur + 1 : 0; bst = Math.max(bst, cur); });
  const gr = on.filter(x => hasSc(x.s)), den = gr.reduce((p, x) => p + Number(x.a.max), 0), pct = den ? gr.reduce((p, x) => p + Number(x.s.score), 0) / den * 100 : 0;
  const bd = [mineAll.length >= 1, ontime.length >= 5, bst >= 3, on.some(x => hasSc(x.s) && Number(x.a.max) > 0 && Number(x.s.score) >= Number(x.a.max)), gr.length >= 3 && pct >= 80,
    AS.length >= 3 && AS.every(a => mineAll.some(s => s.asg === a.id)), on.filter(x => due(x.a) && day(x.s) < due(x.a)).length >= 3, Object.keys(okId).length >= 5, (Number(best) || 0) >= 7];
  xp += 25 * bd.filter(Boolean).length;
  // ภารกิจประจำสัปดาห์ 12 สัปดาห์ล่าสุด (สัปดาห์เริ่มวันจันทร์)
  const D = DA.filter(d => ids.indexOf(d.cls) >= 0), nT = Math.max(1, Math.min(3, AS.length)), w0 = (() => { const x = new Date(now + 'T00:00:00Z'); return addDays(now, -((x.getUTCDay() + 6) % 7)); })();
  let weeks = 0;
  for (let k = 0; k < 12; k++) {
    const ws = addDays(w0, -7 * k), we = addDays(ws, 6), sw = on.filter(x => day(x.s) >= ws && day(x.s) <= we);
    const m1 = sw.filter(x => !late(x)).length >= nT, m2 = sw.filter(x => hasSc(x.s) && Number(x.a.max) > 0 && frac(x) >= 0.8).length >= 1;
    const dl = D.filter(d => { const dd = String(d.date).slice(0, 10); return dd >= ws && dd <= we && dd <= now; });
    let m3 = true;
    if (dl.length) { const dates = {}, okD = {}; dl.forEach(d => { dates[String(d.date).slice(0, 10)] = 1; if (okId[String(d.id)]) okD[String(d.date).slice(0, 10)] = 1; }); m3 = Object.keys(okD).length >= Math.min(2, Object.keys(dates).length); }
    if (m1 && m2 && m3) weeks++;
  }
  xp += 30 * weeks + 3 * (Number(best) || 0);
  return { xp: xp, bd: bd.map(b => (b ? '1' : '0')).join('') };
}
function shopInfo(name, best) {
  const mine = rows('shop').filter(x => x.name === name), spent = mine.reduce((p, x) => p + (Number(x.cost) || 0), 0), earned = coinsEarned(name, best);
  return { owned: mine.map(x => String(x.item)), spent: spent, earned: earned, balance: Math.max(0, earned - spent) };
}
// รายการเอกสารที่นักเรียนแนบ: เก็บได้ไม่เกิน 12 ไฟล์ และรับเฉพาะลิงก์ไฟล์ที่ระบบอัปโหลดไว้ใน Drive เท่านั้น
function cleanFiles(a) {
  const L = Array.isArray(a) ? a : (jparse(a) || []);
  return (Array.isArray(L) ? L : []).filter(f => f && typeof f.u === 'string' && f.u.indexOf('https://drive.google.com/') === 0).slice(0, 12)
    .map(f => ({ n: String(f.n || 'ไฟล์').slice(0, 100), u: String(f.u).slice(0, 300), s: Number(f.s) || 0 }));
}
const deny = () => ({ ok: false, error: 'ไม่มีสิทธิ์ทำรายการนี้' });
let _ss = null;
const ss = () => _ss || (_ss = SS_ID ? SpreadsheetApp.openById(SS_ID) : SpreadsheetApp.getActive());

// เก็บ handle ของชีตไว้ใช้ซ้ำใน request เดียว (ลดการเรียก API ของ Sheets)
const _sh = {};
function sh(t) { _touched[t] = 1; return sh0(t); } // ใช้เมื่อจะเขียน: จดไว้ว่าตารางนี้เปลี่ยน เพื่อล้างแคชเฉพาะตารางนั้นตอนจบ
function sh0(t) {
  if (_sh[t]) return _sh[t];
  let s = ss().getSheetByName(t);
  const w = T[t].length;
  if (!s) { s = ss().insertSheet(t); s.appendRow(T[t]); s.setFrozenRows(1); }
  else {
    // บังคับให้หัวคอลัมน์ตรงกับที่โค้ดคาดหวังเสมอ (กันชีตรุ่นเก่าที่หัวไม่ตรง)
    const h = s.getRange(1, 1, 1, w).getValues()[0].map(x => String(x).trim());
    if (h.join('|') !== T[t].join('|')) s.getRange(1, 1, 1, w).setValues([T[t]]);
  }
  return (_sh[t] = s);
}

// แคชตารางไว้ใน CacheService (ผู้ใช้หลายคนเปิดพร้อมกันไม่ต้องอ่านชีตซ้ำ) ใช้เลขเวอร์ชัน ver เปลี่ยนทุกครั้งที่มีการเขียน
// เวอร์ชันของข้อมูล: แยกรายตาราง (เขียนตารางไหนล้างแคชเฉพาะตารางนั้น) + เวอร์ชันรวม (ใช้กับ poll ของครู) + เวอร์ชันรายนักเรียน
let _ver = null;
const _tv = {}, _touched = {}, _utouch = {};
const newId = () => Utilities.getUuid().slice(0, 8);
function ver() {
  if (_ver) return _ver;
  const c = CacheService.getScriptCache();
  let v = c.get('ver');
  if (!v) { v = newId(); c.put('ver', v, 21600); }
  return (_ver = v);
}
function tv(t) {
  if (_tv[t]) return _tv[t];
  const c = CacheService.getScriptCache();
  let v = c.get('tv:' + t);
  if (!v) { v = newId(); c.put('tv:' + t, v, 21600); }
  return (_tv[t] = v);
}
const ukey = n => 'uv:' + Utilities.base64EncodeWebSafe(String(n)).slice(0, 100);
const touch = t => { _touched[t] = 1; };
const uTouch = n => { _utouch[n] = 1; };
function bumpTouched() {
  const ts = Object.keys(_touched), us = Object.keys(_utouch);
  if (!ts.length && !us.length) return;
  const put = {};
  ts.forEach(t => { _tv[t] = newId(); put['tv:' + t] = _tv[t]; });
  us.forEach(n => { put[ukey(n)] = newId(); });
  _ver = newId(); put['ver'] = _ver;
  CacheService.getScriptCache().putAll(put, 21600);
  Object.keys(_touched).forEach(k => delete _touched[k]); Object.keys(_utouch).forEach(k => delete _utouch[k]);
}
function bump() { Object.keys(T).forEach(touch); bumpTouched(); } // เรียกจากหน้า Apps Script หลังแก้ชีตด้วยมือ: ล้างทุกตาราง
// เวอร์ชันที่นักเรียนใช้ถามว่าข้อมูลเปลี่ยนไหม: ไม่เปลี่ยนตามงานที่เพื่อนส่ง (ลดการดึงข้อมูลเต็มตอนมีคนส่งงานพร้อมกันเยอะ)
function verFor(u) {
  if (u.role === 'teacher') return ver();
  const c = CacheService.getScriptCache(), keys = ['tv:classes', 'tv:members', 'tv:asgs', 'tv:ann', 'tv:daily', 'tv:exams', 'tv:qna', ukey(u.name)], got = c.getAll(keys), put = {};
  const parts = keys.map(k => { let x = got[k]; if (!x) { x = newId(); put[k] = x; } return x; });
  if (Object.keys(put).length) c.putAll(put, 21600);
  parts.push('s' + rows('asgs').filter(a => a.show && !hidA(a)).length, todayBKK()); // วันเปลี่ยน = ผลที่ตั้งเปิดหลังกำหนดส่งอาจเปิดแล้ว // งานตั้งเวลาเพิ่งเผยแพร่ → เวอร์ชันเปลี่ยน นักเรียนได้ข้อมูลใหม่ทันทีโดยไม่ต้องมีใครเขียน
  return parts.join('.');
}

function readRows(t) {
  const v = sh0(t).getDataRange().getValues(), h = v.shift();
  return v.filter(x => x[0] !== '').map(x => {
    const o = {};
    h.forEach((k, i) => {
      const c = typeof x[i] === 'string' ? x[i].trim() : x[i];
      o[k] = c instanceof Date ? Utilities.formatDate(c, 'Asia/Bangkok', (k === 'due' || k === 'date') ? 'yyyy-MM-dd' : k === 'time' ? 'HH:mm' : "yyyy-MM-dd'T'HH:mm") : c;
    });
    ['id', 'cls', 'asg', 'daily'].forEach(k => { if (k in o) o[k] = String(o[k]); });
    return o;
  });
}

function rows(t) {
  const c = CacheService.getScriptCache(), k = 'r:' + tv(t) + ':' + t;
  const hit = c.get(k);
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  const r = readRows(t);
  try { const j = JSON.stringify(r); if (j.length < 90000) c.put(k, j, 120); } catch (e) {} // เกิน 90KB ไม่แคช (อ่านสดทุกครั้ง)
  return r;
}

// ---------- รหัสผ่านและโทเคน ----------
const b64 = x => Utilities.base64EncodeWebSafe(x);

function secret() {
  const p = PropertiesService.getScriptProperties();
  let s = p.getProperty('SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SECRET', s); }
  return s;
}
const sign = s => b64(Utilities.computeHmacSha256Signature(s, secret()));

function hash(pw, salt) {
  let h = salt + pw;
  for (let i = 0; i < 300; i++) h = b64(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt));
  return h;
}

// เก็บรหัสผ่านแบบเข้ารหัสย้อนกลับได้ (เฉพาะรหัสที่ครูตั้ง/ระบบสุ่ม) เพื่อให้ครูเปิดดูและแจกซ้ำได้
const pwKey = salt => Utilities.computeHmacSha256Signature('pw:' + salt, secret());
function encPw(pw, salt) {
  const k = pwKey(salt), p = Utilities.newBlob(String(pw)).getBytes();
  return 'p' + b64(p.map((x, i) => x ^ k[i % k.length]));
}
function decPw(s, salt) {
  try {
    s = String(s || '');
    if (s.charAt(0) !== 'p') return '';
    const k = pwKey(salt), p = Utilities.base64DecodeWebSafe(s.slice(1));
    return Utilities.newBlob(p.map((x, i) => x ^ k[i % k.length])).getDataAsString();
  } catch (e) { return ''; }
}

function mkToken(u) {
  const p = b64(JSON.stringify({ v: 2, n: encodeURIComponent(u.name), r: u.role, e: Date.now() + 30 * 864e5 })); // อายุ 30 วัน (เก็บชื่อแบบ ASCII กันภาษาไทยกลายเป็น ???)
  return p + '.' + sign(p);
}

function whoWhy(tok) {
  try {
    const a = String(tok).split('.');
    if (a.length !== 2) return { why: 'format:' + String(tok).slice(0, 8) };
    if (sign(a[0]) !== a[1]) return { why: 'sig' };
    const o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(a[0])).getDataAsString());
    if (o.v !== 2) return { why: 'old' }; // โทเคนรุ่นเก่า (ชื่อไทยเพี้ยนเป็น ???) ให้ล็อกอินใหม่
    if (!(o.e > Date.now())) return { why: 'exp' };
    return { u: { name: decodeURIComponent(o.n), role: o.r } };
  } catch (e) { return { why: 'err:' + e.message }; }
}
const who = tok => whoWhy(tok).u || null;

// รหัสครูอัตโนมัติ 5 หลัก: ครูคนแรกในชีต = 00000 แล้วเรียงตามลำดับที่สมัคร (ข้ามเลขที่ซ้ำกับรหัส/ชื่อของผู้ใช้อื่น)
function teacherIdState(v) {
  const used = {}; let mx = -1;
  for (let i = 1; i < v.length; i++) {
    used[nmx(v[i][0])] = 1;
    const sid = String(v[i][4] == null ? '' : v[i][4]).trim();
    if (sid) { used[sid.toLowerCase()] = 1; if (v[i][1] === 'teacher' && /^\d{5}$/.test(sid)) mx = Math.max(mx, Number(sid)); }
  }
  return { used: used, next: mx + 1 };
}
// ใส่รหัสให้ครูที่ยังไม่มี (ตามลำดับแถว) คืนรายชื่อครูที่เพิ่งได้รหัส  ต้องเรียกใน lock เท่านั้น
function ensureTeacherIds() {
  const s = sh('users'), v = s.getDataRange().getValues(), st = teacherIdState(v), got = [];
  let n = st.next;
  for (let i = 1; i < v.length; i++) {
    if (v[i][1] !== 'teacher' || String(v[i][4] == null ? '' : v[i][4]).trim()) continue;
    while (st.used[pad5(n)]) n++;
    const id = pad5(n++); st.used[id] = 1;
    s.getRange(i + 1, 5).setNumberFormat('@').setValue(id);
    got.push(String(v[i][0]));
  }
  return got;
}
function myid(u) {
  if (u.role !== 'teacher') return { ok: true, id: '' };
  const got = ensureTeacherIds(), x = userRow(u.name);
  return { ok: true, id: x ? String(x.v[4] || '') : '', isNew: got.indexOf(u.name) >= 0 };
}

function register(b) {
  const n = String(b.name || '').trim(), pw = String(b.password || '');
  if (!n || pw.length < 4) return { ok: false, error: 'ชื่อว่าง หรือรหัสผ่านสั้นกว่า 4 ตัว' };
  const role = b.role === 'teacher' ? 'teacher' : 'student';
  if (role === 'student' && !ALLOW_STUDENT_SIGNUP) return { ok: false, error: 'นักเรียนไม่ต้องสมัครเอง ให้ใช้ชื่อและรหัสผ่านที่ครูแจกให้' };
  if (role === 'teacher' && TEACHER_CODE === 'CHANGE-ME') return { ok: false, error: 'ยังไม่ได้เปลี่ยน TEACHER_CODE ใน Code.gs' };
  if (role === 'teacher' && b.code !== TEACHER_CODE) return { ok: false, error: 'รหัสสมัครครูไม่ถูกต้อง' };
  // ตรวจซ้ำจากชีตจริง (ไม่ใช้แคช) กันสมัครซ้ำ/ชื่อชนกับรหัสนักเรียน
  if (readRows('users').some(u => nmx(u.name) === nmx(n) || (u.sid !== '' && u.sid != null && String(u.sid).toLowerCase() === nmx(n)))) return { ok: false, error: 'ชื่อนี้ถูกใช้แล้ว' };
  if (/^\d{5}$/.test(n)) return { ok: false, error: 'ชื่อที่เป็นเลข 5 หลักล้วนสงวนไว้เป็นรหัสครู/รหัสนักเรียน' };
  let id = '';
  if (role === 'teacher') { ensureTeacherIds(); const v = sh('users').getDataRange().getValues(), st = teacherIdState(v); let k = st.next; while (st.used[pad5(k)]) k++; id = pad5(k); }
  const salt = Utilities.getUuid(), s = sh('users');
  s.appendRow([n, role, salt, hash(pw, salt), '', '']);
  if (id) s.getRange(s.getLastRow(), 5).setNumberFormat('@').setValue(id);
  return { ok: true, token: mkToken({ name: n, role: role }), user: { name: n, role: role, id: id }, id: id };
}

function login(b) {
  const raw = String(b.name || '').trim(), n = nmx(raw);
  if (!n) return { ok: false, error: 'ชื่อหรือรหัสผ่านไม่ถูกต้อง' };
  const cache = CacheService.getScriptCache(), fk = 'f:' + b64(n.slice(0, 100));
  if (Number(cache.get(fk) || 0) >= 5) return { ok: false, error: 'ใส่รหัสผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่ หรือให้ครูรีเซ็ตรหัสให้' };
  const us = rows('users');
  // ล็อกอินด้วยชื่อ หรือรหัส (รหัสนักเรียน/รหัสครู) โดยตรงกับชื่อก่อน
  const u = us.filter(x => nmx(x.name) === n)[0] || us.filter(x => x.sid !== '' && x.sid != null && String(x.sid).trim().toLowerCase() === n)[0];
  if (!u || hash(String(b.password || ''), u.salt) !== u.hash) {
    cache.put(fk, String(Number(cache.get(fk) || 0) + 1), 600); // นับครั้งที่ผิด 10 นาที
    return { ok: false, error: 'ชื่อหรือรหัสผ่านไม่ถูกต้อง' };
  }
  cache.remove(fk);
  return { ok: true, token: mkToken(u), user: { name: u.name, role: u.role, id: u.role === 'teacher' ? String(u.sid || '') : '' } };
}

// ---------- อ่านข้อมูล (กรองตามสิทธิ์) ----------
// คะแนนทีม = ค่าเฉลี่ยต่อคน (ส่งงาน +5, ตรงเวลา +3, คะแนน 0-10, โจทย์ประจำวัน +5) ไม่นับแบบฝึก
function teamStats(clsIds, M, A, S, D, Dn) {
  const out = [];
  clsIds.forEach(cid => {
    const ms = M.filter(m => m.cls === cid && m.team);
    if (!ms.length) return;
    const aMap = {}; A.filter(a => a.cls === cid && !((jparse(a.qopt) || {}).p)).forEach(a => { aMap[a.id] = a; });
    const dIds = D.filter(d => d.cls === cid).map(d => String(d.id)), by = {};
    ms.forEach(m => { (by[m.team] = by[m.team] || { n: 0, pts: 0 }).n++; });
    ms.forEach(m => {
      let p = 0;
      S.filter(s => s.name === m.name && aMap[s.asg]).forEach(s => {
        const a = aMap[s.asg]; p += 5;
        if (!a.due || String(s.at).slice(0, 10) <= a.due) p += 3;
        if (s.score !== '' && s.score != null && Number(a.max) > 0) p += Math.round(Number(s.score) / Number(a.max) * 10);
      });
      const ok = {}; Dn.filter(x => x.name === m.name && String(x.ok) === '1' && dIds.indexOf(String(x.daily)) >= 0).forEach(x => { ok[x.daily] = 1; });
      by[m.team].pts += p + 5 * Object.keys(ok).length;
    });
    Object.keys(by).forEach(t => out.push({ cls: cid, id: t, n: by[t].n, pts: Math.round(by[t].pts / by[t].n * 10) / 10 }));
  });
  return out;
}

function state(u) {
  const C = rows('classes'), M = rows('members'), A = rows('asgs'), S = rows('subs'), N = rows('ann'), D = rows('daily'), Dn = rows('dans'), now = todayBKK(), XE = rows('exams'), XS = rows('escores');
  if (u.role === 'teacher') {
    const cs = C.filter(c => nm(c.teacher) === nm(u.name)), ids = cs.map(c => c.id);
    const as = A.filter(a => ids.indexOf(a.cls) >= 0), aid = as.map(a => a.id);
    const U = {}; rows('users').forEach(x => { U[String(x.name)] = { sid: String(x.sid == null ? '' : x.sid), pw: x.role === 'student' ? decPw(x.pw, x.salt) : '', chg: String(x.chg || '') === 'Y', av: String(x.av || ''), fr: (jparse(x.deco) || {}).frame || '', last: String(x.last || '').slice(0, 10) }; });
    const ms = M.filter(m => ids.indexOf(m.cls) >= 0).map(m => { const i = U[String(m.name)] || {}; return Object.assign({}, m, { sid: i.sid || '', pw: i.pw || '', chg: !!i.chg, av: i.av || '', fr: i.fr || '', last: i.last || '' }); }); // ครูเห็นรหัสนักเรียนและรหัสผ่านที่ตั้งให้ (เฉพาะห้องตัวเอง)
    const ds = D.filter(d => ids.indexOf(d.cls) >= 0 && String(d.date).slice(0, 10) >= addDays(now, -60)), did = ds.map(d => String(d.id)); // ย้อนหลัง 60 วัน
    const myU = rows('users').filter(x => nm(x.name) === nm(u.name))[0] || {};
    const out2 = { now: now, me: { id: (U[u.name] || {}).sid || '', fbk: jparse(myU.fbk) || [] }, classes: cs, members: ms, asgs: as, subs: S.filter(s => aid.indexOf(s.asg) >= 0), ann: N.filter(x => ids.indexOf(x.cls) >= 0), daily: ds, dans: Dn.filter(x => did.indexOf(String(x.daily)) >= 0), teams: teamStats(ids, M, A, S, D, Dn), exams: XE.filter(x => ids.indexOf(x.cls) >= 0), qna: rows('qna').filter(x => aid.indexOf(x.asg) >= 0) };
    out2.escores = XS.filter(x => out2.exams.some(e => String(e.id) === String(x.exam)));
    if (!cs.length) { // ไม่มีห้อง: แนบข้อมูลช่วยวินิจฉัยว่าทำไม
      const allIds = C.map(c => c.id);
      out2._dbg = { user: u.name, nClasses: C.length, teachers: C.map(c => String(c.teacher)).filter((x, i, a2) => a2.indexOf(x) === i).slice(0, 5), orphans: M.map(m => m.cls).filter((x, i, a2) => a2.indexOf(x) === i && allIds.indexOf(x) < 0).length };
    }
    return out2;
  }
  const mine = M.filter(m => m.name === u.name), ids = mine.map(m => m.cls);
  // นักเรียนไม่เห็นเฉลยข้อสอบและเฉลยโจทย์ประจำวัน
  const san = a => {
    if (!a.quiz) return a;
    const q = jparse(a.quiz);
    return Object.assign({}, a, { quiz: q ? JSON.stringify(q.map(x => (x.t === 's' ? { q: x.q, t: 's' } : x.t === 'c' ? { q: x.q, t: 'c', n: (x.a || []).length } : x.t === 'b' ? { t: 'b', p: x.p, x: x.x, y: x.y, w: x.w, h: x.h } : { q: x.q, o: x.o }))) : '' }); // ไม่ส่งเฉลยให้นักเรียน
  };
  const me = rows('users').filter(x => String(x.name) === u.name)[0] || {};
  const hm = hhmmBKK(), vis = d => { const dd = String(d.date).slice(0, 10); return dd <= now && dd >= addDays(now, -45) && !(dd === now && d.time && String(d.time) > hm); };
  const ds = D.filter(d => ids.indexOf(d.cls) >= 0 && vis(d)).map(d => ({ id: d.id, cls: d.cls, date: String(d.date).slice(0, 10), q: d.q, gid: d.gid || '', time: d.time || '', ans: String(d.date).slice(0, 10) < now ? d.ans : undefined })), did = ds.map(d => String(d.id)); // เฉลยแสดงหลังพ้นวันที่กำหนดแล้วเท่านั้น
  const pend = D.filter(d => ids.indexOf(d.cls) >= 0 && String(d.date).slice(0, 10) === now && d.time && String(d.time) > hm).map(d => String(d.time)).sort()[0] || ''; // เวลาที่โจทย์ถัดไปจะเปิด
  const teams = teamStats(ids, M, A, S, D, Dn).map(t => Object.assign(t, { mine: mine.some(m => m.cls === t.cls && m.team === t.id) }));
  const sinfo = shopInfo(u.name, me.best), xi = xpInfo(u.name, ids, me.best);
  const myEx = XE.filter(x => ids.indexOf(x.cls) >= 0 && x.pub === 'Y'), xs = {};
  myEx.forEach(e => { if (e.stat === 'N') return; const sc = XS.filter(x => String(x.exam) === String(e.id) && x.st !== 'absent' && x.score !== '' && x.score != null).map(x => Number(x.score)); if (sc.length) xs[e.id] = { n: sc.length, avg: Math.round(sc.reduce((p, a) => p + a, 0) / sc.length * 100) / 100, mx: Math.max.apply(null, sc), mn: Math.min.apply(null, sc) }; });
  return { exams: myEx, escores: XS.filter(x => x.name === u.name && myEx.some(e => String(e.id) === String(x.exam))), xs: xs, now: now, nowt: hmsBKK(), rel: [pend].concat(A.filter(a => ids.indexOf(a.cls) >= 0 && hidA(a) && String(a.show).slice(0, 10) === now).map(a => String(a.show).slice(11, 16))).filter(Boolean).sort()[0] || '', shop: Object.assign({ cat: SHOP }, sinfo), me: { av: String(me.av || ''), streak: Number(me.streak) || 0, best: Number(me.best) || 0, last: String(me.last || '').slice(0, 10), deco: jparse(me.deco) || {}, xp: xi.xp, bd: xi.bd }, classes: C.filter(c => ids.indexOf(c.id) >= 0), members: mine, asgs: A.filter(a => ids.indexOf(a.cls) >= 0 && !hidA(a)).map(san), subs: S.filter(s => s.name === u.name).map(s => subFor(s, A.filter(a => a.id === s.asg)[0])), ann: N.filter(x => ids.indexOf(x.cls) >= 0), qna: qnaFor(u.name, A.filter(a => ids.indexOf(a.cls) >= 0 && !hidA(a)).map(a => a.id)), daily: ds, dans: Dn.filter(x => x.name === u.name && did.indexOf(String(x.daily)) >= 0), teams: teams };
}

// ถาม-ตอบที่นักเรียนเห็น: คำถามของตัวเองทั้งหมด + คำถามของเพื่อนที่ครูตอบแล้ว (ไม่แสดงชื่อเพื่อน)
function qnaFor(name, aids) {
  return rows('qna').filter(x => aids.indexOf(x.asg) >= 0 && (x.name === name || String(x.reply || '').trim()))
    .map(x => (x.name === name ? Object.assign({}, x, { mine: 1 }) : Object.assign({}, x, { name: '' })));
}

function doGet(e) {
  const p = e.parameter || {}, w = whoWhy(p.token);
  if (!w.u) return out({ error: 'auth', why: w.why });
  // เลขเวอร์ชันของข้อมูลเปลี่ยนทุกครั้งที่มีการเขียน: ถ้าหน้าเว็บมีเวอร์ชันล่าสุดอยู่แล้วตอบสั้นๆ (เร็วและประหยัดโควตา)
  const v = verFor(w.u);
  if (p.since && p.since === v) return out({ same: true, ver: v });
  const s = state(w.u);
  s.ver = v;
  return out(s);
}

// ---------- เขียนข้อมูล (ตรวจสิทธิ์ทุกครั้ง) ----------
function join(u, b) {
  if (u.role !== 'student') return { ok: false, error: 'เฉพาะนักเรียน' };
  const code = String(b.code || '').trim().toUpperCase();
  const c = rows('classes').filter(x => String(x.code).toUpperCase() === code)[0];
  if (!c) return { ok: false, error: 'ไม่พบรหัสห้องนี้' };
  if (!rows('members').some(m => m.cls === c.id && m.name === u.name)) sh('members').appendRow([Utilities.getUuid().slice(0, 8), c.id, u.name]);
  return { ok: true, cls: c.id };
}

const withRetry = (fn, n) => { let last; for (let i = 0; i < (n || 3); i++) { try { return fn(); } catch (e) { last = e; Utilities.sleep(400 * Math.pow(2, i) + Math.floor(Math.random() * 300)); } } throw last; };
function uploadDir() {
  const p = PropertiesService.getScriptProperties();
  let id = p.getProperty('UPLOAD_DIR');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const lk = LockService.getScriptLock();
  lk.waitLock(10000);
  try { // สร้างโฟลเดอร์ครั้งเดียว (กันพร้อมกันแล้วสร้างซ้ำหลายโฟลเดอร์)
    id = p.getProperty('UPLOAD_DIR');
    if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
    const it = DriveApp.getFoldersByName('ห้องเรียน-ไฟล์งาน'), d = it.hasNext() ? it.next() : DriveApp.createFolder('ห้องเรียน-ไฟล์งาน');
    p.setProperty('UPLOAD_DIR', d.getId());
    return d;
  } finally { lk.releaseLock(); }
}
// อัปโหลดไฟล์: ส่ง key เดิมซ้ำ (ตอนลองใหม่) จะได้ไฟล์เดิม ไม่สร้างซ้ำ; ถ้า Drive ติดขัดจะลองซ้ำเอง แล้วตอบ busy ให้หน้าเว็บลองใหม่
function upload(u, b) {
  if (!b.data || String(b.data).length > 21e6) return { ok: false, error: 'ไฟล์ใหญ่เกิน 15 MB' };
  const cache = CacheService.getScriptCache(), key = b.key ? 'up:' + String(b.key).slice(0, 80) : '';
  if (key) { const hit = cache.get(key); if (hit) return { ok: true, url: hit, dup: true }; }
  try {
    const url = withRetry(() => {
      const file = uploadDir().createFile(Utilities.newBlob(Utilities.base64Decode(b.data), b.type || 'application/octet-stream', String(b.name || 'file').slice(0, 100)));
      try { file.setDescription(u.name); } catch (e) {} // จดชื่อผู้อัปโหลดไว้ตรวจสิทธิ์ตอนเปิดดู
      try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {} // แชร์ไม่สำเร็จไม่ถือว่าล้มเหลว (ระบบเปิดไฟล์ให้ผ่านเซิร์ฟเวอร์ได้อยู่แล้ว)
      return file.getUrl();
    }, 3);
    if (key) cache.put(key, url, 21600);
    return { ok: true, url: url };
  } catch (e) { return { ok: false, error: 'busy', retry: true, detail: String(e && e.message || e).slice(0, 120) }; }
}

function write(u, b) {
  const t = b.table, r = b.row || {}, del = b.op === 'del', isT = u.role === 'teacher';
  if (['classes', 'asgs', 'subs', 'ann', 'daily', 'exams', 'qna'].indexOf(t) < 0) return deny();
  let ex = rows(t).filter(x => x.id === String(r.id))[0];
  if (t === 'subs' && !isT) { // นักเรียน 1 คนมีงานส่งได้ 1 แถวต่อ 1 งาน: ถ้าส่ง id ใหม่มา ให้ถือว่าเป็นการแก้แถวเดิม (กันสร้างแถวซ้ำเพื่อเลี่ยงล็อกคะแนน/ปั๊มเหรียญ)
    const dup = rows('subs').filter(x => x.asg === String(r.asg) && x.name === u.name)[0];
    if (dup) { ex = dup; r.id = dup.id; }
  }
  const mine = rows('classes').filter(c => nm(c.teacher) === nm(u.name)).map(c => c.id);
  let row = r;
  if (t === 'classes') {
    if (!isT || (ex && nm(ex.teacher) !== nm(u.name))) return deny();
    row = Object.assign({}, r, { teacher: u.name });
  } else if (t === 'exams') {
    const cl = ex ? ex.cls : r.cls;
    if (!isT || mine.indexOf(cl) < 0) return deny();
    const mx = Number(r.max);
    if (!del && (!String(r.title || '').trim() || !(mx > 0))) return { ok: false, error: 'ใส่ชื่อการสอบและคะแนนเต็ม (มากกว่า 0)' };
    row = Object.assign({}, r, { cls: cl, pub: ex ? ex.pub : '', pubat: ex ? ex.pubat : '', inc: r.inc === 'N' ? 'N' : 'Y', stat: r.stat === 'N' ? 'N' : 'Y' }); // การประกาศผลทำผ่าน op xpub เท่านั้น
  } else if (t === 'daily') {
    const cl = ex ? ex.cls : r.cls;
    if (!isT || mine.indexOf(cl) < 0) return deny();
    row = Object.assign({}, r, { cls: cl });
  } else if (t === 'qna') { // ถามครู: นักเรียนถาม/ลบคำถามตัวเองที่ยังไม่ถูกตอบ · ครูตอบหรือลบในห้องตัวเอง
    const aid = ex ? ex.asg : String(r.asg || ''), a = rows('asgs').filter(x => x.id === aid)[0];
    if (!a) return deny();
    if (isT) {
      if (mine.indexOf(a.cls) < 0 || !ex) return deny();
      const rp = String(r.reply || '').trim().slice(0, 1000);
      row = Object.assign({}, ex, { reply: rp, rat: rp ? nowBKK() : '' });
    } else {
      if (!rows('members').some(m => m.cls === a.cls && m.name === u.name) || hidA(a)) return deny();
      if (ex && (ex.name !== u.name || String(ex.reply || '').trim())) return deny();
      const tx = String(r.text || '').trim().slice(0, 500);
      if (!del && !tx) return { ok: false, error: 'พิมพ์คำถามก่อน' };
      if (!ex && !del && rows('qna').filter(x => x.asg === aid && x.name === u.name).length >= 10) return { ok: false, error: 'ถามในงานนี้ได้ไม่เกิน 10 คำถาม' };
      row = { id: ex ? ex.id : String(r.id || newId()), asg: aid, name: u.name, text: tx, at: ex ? ex.at : nowBKK(), reply: '', rat: '' };
    }
  } else if (t === 'ann') {
    const cl = ex ? ex.cls : r.cls;
    if (!isT || mine.indexOf(cl) < 0) return deny();
    row = Object.assign({}, r, { cls: cl, at: ex ? ex.at : nowBKK() });
  } else if (t === 'asgs') {
    if (!isT || mine.indexOf(r.cls) < 0 || (ex && mine.indexOf(ex.cls) < 0)) return deny();
  } else {
    const a = rows('asgs').filter(x => x.id === String(ex ? ex.asg : r.asg))[0];
    if (!a) return deny();
    if (isT) { // ครู: ให้คะแนน/ลบได้เฉพาะงานในห้องตัวเอง
      if (!ex || mine.indexOf(a.cls) < 0) return deny();
      row = del ? ex : Object.assign({}, ex, { score: r.score, fb: r.fb, rx: cleanRx(r.rx != null ? r.rx : ex.rx), rfurl: r.rfurl != null ? r.rfurl : (ex.rfurl || ''), rfname: r.rfname != null ? r.rfname : (ex.rfname || ''), ret: r.ret != null ? (String(r.ret) === '1' ? '1' : '') : (ex.ret || ''), retfb: r.retfb != null ? String(r.retfb).slice(0, 300) : (ex.retfb || '') });
    } else {   // นักเรียน: ส่งงานของตัวเองได้ และห้ามแก้หลังครูให้คะแนนแล้ว
      const ok = rows('members').some(m => m.cls === a.cls && m.name === u.name);
      if (del || !ok || (ex && (ex.name !== u.name || ex.score !== ''))) return deny();
      if (hidA(a)) return deny();
      if (a.mode === 'hard' && a.due && todayBKK() > a.due) return { ok: false, error: 'หมดเวลาส่งงานแล้ว (ปิดรับหลังกำหนด)' };
      row = Object.assign({}, r, { name: u.name, score: '', fb: '', at: nowBKK(), rx: ex ? ex.rx : '', rfurl: '', rfname: '', ret: '', retfb: '' }); // เวลาส่งใช้เวลาของเซิร์ฟเวอร์ · ส่งใหม่ = ล้างสถานะส่งกลับแก้ไข
      if (r.files != null) { const FL = cleanFiles(r.files); row.files = JSON.stringify(FL); row.fname = FL[0] ? FL[0].n : ''; row.furl = FL[0] ? FL[0].u : ''; }
      else row.files = ex ? (ex.files || '') : '';
      const qs = jparse(a.quiz), qo = jparse(a.qopt) || {};
      if (qs && qs.length) { // แบบทดสอบปรนัย: ตรวจอัตโนมัติฝั่งเซิร์ฟเวอร์
        if (qo.p) return { ok: false, error: 'แบบฝึกหัดนี้ไม่ต้องส่ง ใช้ปุ่มตรวจคำตอบ' };
        let over = false;
        if (qo.t > 0) {
          const st = rows('qstart').filter(x => x.asg === a.id && x.name === u.name)[0];
          if (!st) return { ok: false, error: 'กรุณากดเริ่มทำแบบทดสอบก่อน' };
          over = Date.now() - Number(st.at) > qo.t * 60000 + 30000; // เผื่อเวลา 30 วินาที
        }
        const ans = ((jparse(r.text) || {}).a || []).slice(0, qs.length).map(cleanAns);
        const res = qs.map((q, i) => qPts(q, ans[i])), c = rSum(res), tot = qs.reduce((p, q) => p + qW(q), 0) || 1, hasC = qs.some(q => q.t === 'c');
        row.text = JSON.stringify({ a: ans, r: res });
        row.score = over ? 0 : Math.round(c / tot * Number(a.max) * 100) / 100;
        row.fb = 'ตรวจอัตโนมัติ: ถูก ' + c + '/' + tot + (hasC ? ' (นับช่องเติมคำทีละช่อง)' : ' ข้อ') + (over ? ' (ส่งเกินเวลา = 0 คะแนน)' : '');
      }
    }
  }
  if (t === 'subs') uTouch(isT ? (ex ? ex.name : '') : u.name); // นักเรียนที่เป็นเจ้าของงานต้องเห็นการเปลี่ยนแปลง (ส่งงาน/ครูตรวจ)
  const s = sh(t), h = T[t];
  const i = s.getRange(1, 1, s.getLastRow(), 1).getValues().flat().map(String).indexOf(String(row.id));
  if (del) { if (i > 0) s.deleteRow(i + 1); }
  else {
    const a = h.map(k => row[k] == null ? '' : row[k]);
    if (i > 0) s.getRange(i + 1, 1, 1, h.length).setValues([a]); else s.appendRow(a);
  }
  return { ok: true };
}

// ครู/นักเรียนเปิดดูไฟล์ในหน้าเว็บ: ส่งไฟล์กลับเป็น base64 หลังตรวจสิทธิ์ (นักเรียน = งานของตัวเอง/โจทย์ในห้องที่เรียน, ครู = ห้องตัวเอง)
function getfile(u, b) {
  const url = String(b.url || ''), m = url.match(/\/d\/([\w-]+)/) || url.match(/[?&]id=([\w-]+)/);
  if (!m) return { ok: false, error: 'ลิงก์ไฟล์ไม่ถูกต้อง' };
  const id = m[1], A = rows('asgs'), SB = rows('subs'), M = rows('members');
  let ok = false;
  let ownOnly = true;
  SB.filter(s => String(s.furl).indexOf(id) >= 0 || String(s.rfurl || '').indexOf(id) >= 0 || String(s.files || '').indexOf(id) >= 0).forEach(s => {
    const a = A.filter(x => x.id === s.asg)[0];
    if (!a) return;
    if (u.role === 'teacher') { if (ownClass(u, a.cls)) { ok = true; ownOnly = false; } } else if (s.name === u.name) ok = true;
  });
  A.filter(a => String(a.furl).indexOf(id) >= 0).forEach(a => {
    if (u.role === 'teacher') { if (ownClass(u, a.cls)) { ok = true; ownOnly = false; } } else if (!hidA(a) && M.some(x => x.cls === a.cls && x.name === u.name)) { ok = true; ownOnly = false; } // ไฟล์ของงานที่ยังไม่ถึงเวลาเผยแพร่ นักเรียนเปิดไม่ได้
  });
  if (!ok) return deny();
  const f = DriveApp.getFileById(id);
  if (u.role === 'student' && ownOnly) { // งานของตัวเอง: ไฟล์ต้องเป็นไฟล์ที่ตัวเองอัปโหลด (กันอ้างลิงก์ไฟล์ของเพื่อน)
    const dsc = String(f.getDescription ? f.getDescription() : '');
    if (dsc && dsc !== u.name) return deny();
  }
  if (f.getSize() > 15 * 1024 * 1024) return { ok: false, error: 'ไฟล์ใหญ่เกินไป' };
  const bl = f.getBlob();
  return { ok: true, mime: bl.getContentType(), name: f.getName(), data: Utilities.base64Encode(bl.getBytes()) };
}

// ---------- เกม/ลูกเล่น ----------
// ความเห็นสำเร็จรูปของครู (สูงสุด 40 ข้อความ ข้อความละไม่เกิน 200 ตัวอักษร)
function setFbk(u, b) {
  if (u.role !== 'teacher') return deny();
  const L = (Array.isArray(b.list) ? b.list : []).map(x => String(x == null ? '' : x).trim().slice(0, 200)).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 40);
  const x = userRow(u.name);
  if (!x) return { ok: false, error: 'ไม่พบบัญชีครู' };
  sh('users'); x.s.getRange(x.i, T.users.indexOf('fbk') + 1).setNumberFormat('@').setValue(JSON.stringify(L));
  touch('users'); uTouch(u.name);
  return { ok: true };
}
function userRow(name) {
  const s = sh0('users'), v = s.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][0]).toLowerCase() === String(name).toLowerCase()) return { s: s, i: i + 1, v: v[i] };
  return null;
}
// นับวันที่เข้าใช้งานติดต่อกัน (เรียกวันละครั้ง)
function ping(u) {
  if (u.role !== 'student') return { ok: true };
  const x = userRow(u.name);
  if (!x) return deny();
  const today = todayBKK(), last = String(x.v[9] || '').slice(0, 10);
  let streak = Number(x.v[8]) || 0, best = Number(x.v[10]) || 0;
  if (last !== today) {
    touch('users'); uTouch(u.name);
    streak = last === addDays(today, -1) ? streak + 1 : 1;
    best = Math.max(best, streak);
    x.s.getRange(x.i, 9).setValue(streak);
    x.s.getRange(x.i, 10).setNumberFormat('@').setValue(today);
    x.s.getRange(x.i, 11).setValue(best);
  }
  return { ok: true, streak: streak, best: best, last: today };
}
function setav(u, b) {
  if (u.role !== 'student') return deny();
  const AVMX = [5, 2, 12, 9, 6, 4, 5, 2, 5, 7, 7, 11, 6]; // ค่าสูงสุดของแต่ละส่วนในอวตารออกแบบเอง (ต้องตรงกับ index.html)
  if (/^c:[0-9a-z]{13}$/.test(String(b.av))) { // อวตารออกแบบเอง: ตรวจทุกส่วน และของแต่งที่ต้องซื้อ
    const p = String(b.av).slice(2).split('').map(ch => parseInt(ch, 36));
    if (p.some((n, i) => !(n >= 0 && n <= AVMX[i]))) return deny();
    const own = rows('shop').filter(x => x.name === u.name).map(x => String(x.item));
    if (SHOP.some(x => x.t === 'acc' && ((x.sl === 'a' && x.k === p[11]) || (x.sl === 'x' && x.k === p[12])) && own.indexOf(x.id) < 0)) return deny();
  } else if (AVT.indexOf(b.av) < 0) {
    const it = SHOP.filter(x => x.t === 'avatar' && x.e === b.av)[0];
    if (!it || !rows('shop').some(x => x.name === u.name && String(x.item) === it.id)) return deny(); // อวตารพิเศษต้องซื้อก่อน
  }
  const x = userRow(u.name);
  if (!x) return deny();
  touch('users'); uTouch(u.name);
  x.s.getRange(x.i, 8).setNumberFormat('@').setValue(String(b.av)); // เก็บเป็นข้อความเสมอ (กันชีตแปลงรหัสอวตาร)
  return { ok: true };
}
// ซื้อของตกแต่งด้วยเหรียญ (ตรวจยอดที่เซิร์ฟเวอร์)
function buy(u, b) {
  if (u.role !== 'student') return deny();
  const it = shopItem(b.item);
  if (!it) return { ok: false, error: 'ไม่พบสินค้า' };
  const x = userRow(u.name);
  if (rows('shop').some(s => s.name === u.name && String(s.item) === it.id)) return { ok: false, error: 'มีสินค้านี้แล้ว' };
  const info = shopInfo(u.name, x ? x.v[10] : 0);
  if (info.balance < it.c) return { ok: false, error: 'เหรียญไม่พอ (ขาดอีก ' + (it.c - info.balance) + ' เหรียญ)' };
  uTouch(u.name);
  sh('shop').appendRow([Utilities.getUuid().slice(0, 8), u.name, it.id, it.c, nowBKK()]);
  return { ok: true, balance: info.balance - it.c, item: it.id };
}
// ใส่/ถอดของตกแต่ง slot = frame | title | theme  (item = '' คือถอด)
function equip(u, b) {
  const slot = { frame: 'frame', title: 'title', theme: 'theme', fx: 'fx', pet: 'pet', name: 'name' }[b.slot];
  if (u.role !== 'student' || !slot) return deny();
  const id = String(b.item || '');
  if (id) {
    const it = shopItem(id);
    if (!it || it.t !== slot || !rows('shop').some(s => s.name === u.name && String(s.item) === id)) return deny();
  }
  const x = userRow(u.name);
  if (!x) return deny();
  const d = jparse(x.v[11]) || {};
  touch('users'); uTouch(u.name);
  if (id) d[slot] = id; else delete d[slot];
  x.s.getRange(x.i, 12).setValue(JSON.stringify(d));
  return { ok: true, deco: d };
}
// ---------- สอบกระดาษ: ครูกรอกคะแนนแล้วประกาศผลให้นักเรียนทราบ ----------
const examOf = (u, id) => { const e = rows('exams').filter(x => String(x.id) === String(id))[0]; return e && ownClass(u, e.cls) ? e : null; };
// บันทึกคะแนนหลายคนในครั้งเดียว (เขียนชีตแบบก้อนเดียว ไม่ช้าเมื่อมีนักเรียนเยอะ)
function xscores(u, b) {
  if (u.role !== 'teacher') return deny();
  const e = examOf(u, b.exam);
  if (!e) return deny();
  const mem = rows('members').filter(m => m.cls === e.cls).map(m => String(m.name)), max = Number(e.max) || 0;
  const s = sh('escores'), v = s.getDataRange().getValues(), idx = {}, bad = [], add = [];
  for (let i = 1; i < v.length; i++) if (String(v[i][1]) === String(e.id)) idx[String(v[i][2])] = i;
  let n = 0, changed = false;
  (b.list || []).forEach(it => {
    const name = String(it.name);
    if (mem.indexOf(name) < 0) { bad.push(name + ' (ไม่ได้อยู่ในห้อง)'); return; }
    const st = it.st === 'absent' ? 'absent' : '';
    let sc = (st || it.score === '' || it.score == null) ? '' : Number(it.score);
    if (sc !== '' && (!isFinite(sc) || sc < 0 || sc > max)) { bad.push(name + ' (คะแนนต้องอยู่ระหว่าง 0-' + max + ')'); return; }
    const row = [e.id + '~' + name, e.id, name, sc, st, String(it.cmt || '').slice(0, 300), nowBKK()];
    if (idx[name] !== undefined) { v[idx[name]] = row; changed = true; } else { add.push(row); idx[name] = -1; }
    uTouch(name); n++;
  });
  if (changed) s.getRange(2, 1, v.length - 1, 7).setValues(v.slice(1));
  if (add.length) s.getRange(s.getLastRow() + 1, 1, add.length, 7).setValues(add);
  return { ok: true, n: n, bad: bad };
}
// ประกาศ/ยกเลิกประกาศผลสอบ: นักเรียนทุกคนในห้องจะเห็น (เฉพาะคะแนนของตัวเอง) ตั้งแต่ประกาศ
function xpub(u, b) {
  if (u.role !== 'teacher') return deny();
  const e = examOf(u, b.exam);
  if (!e) return deny();
  const s = sh('exams'), v = s.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][0]) === String(e.id)) {
      s.getRange(i + 1, 9, 1, 2).setNumberFormat('@').setValues([[b.pub ? 'Y' : '', b.pub ? nowBKK() : '']]);
      rows('members').filter(m => m.cls === e.cls).forEach(m => uTouch(m.name));
      return { ok: true, pub: !!b.pub, n: rows('escores').filter(x => String(x.exam) === String(e.id) && (x.score !== '' || x.st === 'absent')).length };
    }
  }
  return deny();
}
function xdel(u, b) {
  if (u.role !== 'teacher') return deny();
  const e = examOf(u, b.exam);
  if (!e) return deny();
  const es = sh('escores'), ev = es.getDataRange().getValues();
  for (let i = ev.length - 1; i > 0; i--) if (String(ev[i][1]) === String(e.id)) es.deleteRow(i + 1);
  const s = sh('exams'), v = s.getDataRange().getValues();
  for (let i = v.length - 1; i > 0; i--) if (String(v[i][0]) === String(e.id)) s.deleteRow(i + 1);
  rows('members').filter(m => m.cls === e.cls).forEach(m => uTouch(m.name));
  return { ok: true };
}
// ครูแบ่งทีม: map = { ชื่อนักเรียน: สีทีม หรือ '' }
function setteam(u, b) {
  if (u.role !== 'teacher' || !ownClass(u, b.cls)) return deny();
  const s = sh('members'), v = s.getDataRange().getValues(), map = b.map || {};
  if (v.length < 2) return { ok: true };
  const col = [];
  for (let i = 1; i < v.length; i++) {
    let t = String(v[i][3] || '');
    if (String(v[i][1]) === String(b.cls) && Object.prototype.hasOwnProperty.call(map, String(v[i][2]))) { t = TEAMS.indexOf(map[String(v[i][2])]) >= 0 ? map[String(v[i][2])] : ''; }
    col.push([t]);
  }
  s.getRange(2, 4, col.length, 1).setValues(col);
  return { ok: true };
}
// ครูโพสต์โจทย์ประจำวันครั้งเดียวถึงหลายห้องพร้อมกัน (ตั้งเวลาเปิดได้)
function dpost(u, b) {
  if (u.role !== 'teacher') return deny();
  const date = String(b.date || '').slice(0, 10), q = String(b.q || '').trim(), ans = String(b.ans || '').trim(), tm = String(b.time || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !q || !ans) return { ok: false, error: 'กรอกวันที่ โจทย์ และคำตอบให้ครบ' };
  const time = /^\d{1,2}:\d{2}$/.test(tm) ? ('0' + tm.split(':')[0]).slice(-2) + ':' + tm.split(':')[1] : '';
  // โพสต์ให้นักเรียนทุกคนของครูเสมอ (ทุกห้องที่ครูเป็นเจ้าของ) ถ้าระบุ classes มาจะจำกัดตามนั้น (เผื่อใช้ภายหลัง)
  const mineIds = rows('classes').filter(c => nm(c.teacher) === nm(u.name)).map(c => c.id);
  const want = (b.classes || []).map(String);
  const cl = (want.length ? want : mineIds).filter((c, i, a) => a.indexOf(c) === i && mineIds.indexOf(c) >= 0);
  if (!cl.length) return { ok: false, error: 'ยังไม่มีชั้นเรียน สร้างห้องก่อนจึงจะโพสต์โจทย์ได้' };
  const gid = Utilities.getUuid().slice(0, 8), s = sh('daily');
  cl.forEach(c => {
    s.appendRow([Utilities.getUuid().slice(0, 8), c, '', q, ans, '', gid]);
    const row = s.getLastRow();
    s.getRange(row, 3).setNumberFormat('@').setValue(date);   // เก็บเป็นข้อความ กัน Sheets แปลงเป็นวันที่/เวลา
    if (time) s.getRange(row, 6).setNumberFormat('@').setValue(time);
  });
  return { ok: true, n: cl.length, gid: gid };
}
function ddel(u, b) {
  if (u.role !== 'teacher') return deny();
  const s = sh('daily'), v = s.getDataRange().getValues();
  let n = 0;
  for (let i = v.length - 1; i > 0; i--) {
    const hit = (b.gid && String(v[i][6] || '') === String(b.gid)) || (b.id && String(v[i][0]) === String(b.id));
    if (hit && ownClass(u, String(v[i][1]))) { s.deleteRow(i + 1); n++; }
  }
  return { ok: true, n: n };
}
// นักเรียนตอบโจทย์ท้าทายประจำวัน (ตอบได้เฉพาะวันที่กำหนด ผิดได้ไม่เกิน 5 ครั้ง)
function dcheck(u, b) {
  if (u.role !== 'student') return { ok: false, error: 'เฉพาะนักเรียน' };
  const d = rows('daily').filter(x => String(x.id) === String(b.id))[0];
  if (!d) return { ok: false, error: 'ไม่พบโจทย์' };
  if (!rows('members').some(m => m.cls === d.cls && m.name === u.name)) return deny();
  if (String(d.date).slice(0, 10) !== todayBKK()) return { ok: false, error: 'โจทย์นี้ตอบได้เฉพาะวันที่ครูกำหนด' };
  if (d.time && String(d.time) > hhmmBKK()) return { ok: false, error: 'ยังไม่ถึงเวลาเปิดโจทย์ (เปิด ' + d.time + ' น.)' };
  const mine = rows('dans').filter(x => String(x.daily) === String(d.id) && x.name === u.name);
  if (mine.some(x => String(x.ok) === '1')) return { ok: true, correct: true, already: true, left: 0 };
  if (mine.length >= 5) return { ok: false, error: 'ตอบผิดครบ 5 ครั้งแล้ว' };
  const good = checkAns(b.a, d.ans);
  uTouch(u.name);
  sh('dans').appendRow([Utilities.getUuid().slice(0, 8), String(d.id), u.name, good ? 1 : 0, nowBKK(), String(b.a == null ? '' : b.a).trim().slice(0, 80)]);
  return { ok: true, correct: good, left: 5 - mine.length - 1 };
}
// เริ่มจับเวลาแบบทดสอบ (เรียกซ้ำได้ จะคืนเวลาที่เหลือ)
function qstart(u, b) {
  const a = rows('asgs').filter(x => x.id === String(b.asg))[0];
  if (u.role !== 'student' || !a) return deny();
  if (!rows('members').some(m => m.cls === a.cls && m.name === u.name)) return deny();
  const qo = jparse(a.qopt) || {};
  if (!(qo.t > 0)) return { ok: false, error: 'แบบทดสอบนี้ไม่จับเวลา' };
  if (rows('subs').some(s => s.asg === a.id && s.name === u.name)) return { ok: false, error: 'ส่งแล้ว' };
  if (a.mode === 'hard' && a.due && todayBKK() > a.due) return { ok: false, error: 'หมดเวลาส่งงานแล้ว (ปิดรับหลังกำหนด)' };
  let st = rows('qstart').filter(x => x.asg === a.id && x.name === u.name)[0];
  const now = Date.now();
  if (!st) { sh('qstart').appendRow([Utilities.getUuid().slice(0, 8), a.id, u.name, now]); st = { at: now }; }
  return { ok: true, left: Math.max(0, qo.t * 60000 - (now - Number(st.at))) };
}
// โหมดฝึก: ตรวจคำตอบพร้อมเฉลยทันที ไม่บันทึกคะแนน
function subFor(s, a) { // ซ่อนคะแนน/ถูกผิดจนกว่าจะเปิดเผย · เปิดแล้วแนบเฉลยให้เฉพาะคนที่ส่งแล้ว
  if (!a || !a.quiz) return s;
  if (resHid(a)) { const j = jparse(s.text) || {}; return Object.assign({}, s, { score: '', fb: '', text: JSON.stringify({ a: j.a || [] }), hid: 1 }); }
  if (keyOn(a)) { const qs = jparse(a.quiz) || []; return Object.assign({}, s, { key: JSON.stringify(qs.map(qKeyS)) }); }
  return s;
}

function qcheck(u, b) {
  const a = rows('asgs').filter(x => x.id === String(b.asg))[0];
  if (!a) return deny();
  if (u.role === 'teacher' ? !ownClass(u, a.cls) : !rows('members').some(m => m.cls === a.cls && m.name === u.name)) return deny();
  const qo = jparse(a.qopt) || {}, qs = jparse(a.quiz) || [];
  if (!qo.p || !qs.length) return { ok: false, error: 'ไม่ใช่แบบฝึกหัด' };
  const ans = (Array.isArray(b.a) ? b.a : []).map(cleanAns), res = qs.map((q, i) => qPts(q, ans[i]));
  return { ok: true, r: res, correct: qo.k ? null : qs.map(qKeyS), score: rSum(res), total: qs.reduce((p, q) => p + qW(q), 0) };
}

// ---------- จัดการรายชื่อและรหัสผ่าน ----------
const pin = () => String(Math.floor(100000 + Math.random() * 900000)); // รหัสสุ่ม 6 หลัก
const ownClass = (u, id) => rows('classes').some(c => c.id === String(id) && nm(c.teacher) === nm(u.name));

function setPw(name, pw, mode) { // mode: 'set' = ครู/ระบบตั้งให้ (เก็บรหัสให้ครูดู), 'self' = นักเรียนเปลี่ยนเอง (คงรหัสเริ่มต้นไว้ แล้วทำเครื่องหมายว่าเปลี่ยนแล้ว)
  const s = sh('users'), v = s.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][0]).toLowerCase() === String(name).toLowerCase()) {
      const salt = Utilities.getUuid();
      s.getRange(i + 1, 3, 1, 2).setValues([[salt, hash(pw, salt)]]);
      if (mode === 'set') {
        // encPw ผูกกับ salt จึงเข้ารหัสด้วย salt ใหม่ แล้วล้างเครื่องหมายเปลี่ยนเอง
        s.getRange(i + 1, 6, 1, 2).setNumberFormat('@').setValues([[encPw(pw, salt), '']]);
      } else {
        const old = decPw(v[i][5], v[i][2]); // ถอดรหัสเริ่มต้นด้วย salt เดิมก่อน แล้วเข้ารหัสใหม่ด้วย salt ใหม่
        s.getRange(i + 1, 6, 1, 2).setNumberFormat('@').setValues([[old ? encPw(old, salt) : '', 'Y']]);
      }
      return true;
    }
  }
  return false;
}

// ครูเพิ่มรายชื่อเข้าห้อง: สร้างบัญชีนักเรียนให้ (รหัสสุ่ม 4 หลักถ้าไม่ระบุ) และใส่เข้าห้อง
function setSid(name, sid) {
  const s = sh('users'), v = s.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][0]).toLowerCase() === String(name).toLowerCase()) { s.getRange(i + 1, 5).setNumberFormat('@').setValue(sid); return; }
  }
}

function roster(u, b) {
  if (u.role !== 'teacher' || !ownClass(u, b.cls)) return deny();
  // อ่านจากชีตจริงทุกครั้ง (ไม่ใช้แคช) เพื่อให้เห็นบัญชีที่ครูคนอื่นเพิ่งสร้างเสมอ และทำงานใน lock ทีละคำสั่ง จึงไม่เกิดบัญชีซ้ำ
  const us = readRows('users'), mem = readRows('members'), res = { created: [], existing: [], skipped: [], notes: [] };
  const bySid = {}, byName = {};
  us.forEach(y => { if (y.sid !== '' && y.sid != null) bySid[String(y.sid).trim().toLowerCase()] = y; byName[nmx(y.name)] = y; });
  (b.list || []).forEach(it => {
    const n = String(it.name || '').trim(), sid = String(it.sid || '').trim();
    if (!n && !sid) return;
    // 1) หาบัญชีเดิมจากรหัสนักเรียนก่อน  2) ถ้าไม่เจอค่อยหาจากชื่อ (ไม่สนช่องว่างซ้ำ/ตัวพิมพ์)
    let x = sid ? bySid[sid.toLowerCase()] : null, how = x ? 'sid' : '';
    if (!x && n) {
      x = byName[nmx(n)]; how = x ? 'name' : '';
      if (x && sid && x.sid !== '' && x.sid != null && String(x.sid) !== sid) { res.skipped.push(n + ' (ชื่อนี้มีบัญชีอยู่แล้วด้วยรหัส ' + x.sid + ' ไม่ตรงกับ ' + sid + ')'); return; }
    }
    if (x && x.role !== 'student') { res.skipped.push((n || sid) + ' (ตรงกับบัญชีครู)'); return; }
    if (!x && !n) { res.skipped.push(sid + ' (ไม่มีชื่อ)'); return; }
    if (!x && sid && byName[nmx(sid)]) { res.skipped.push(n + ' (รหัสนักเรียนซ้ำกับชื่อผู้ใช้อื่น)'); return; }
    let canon;
    if (!x) {
      const pw = String(it.pw || '').trim() || pin(), salt = Utilities.getUuid(), s = sh('users');
      s.appendRow([n, 'student', salt, hash(pw, salt), '', encPw(pw, salt)]);
      if (sid) s.getRange(s.getLastRow(), 5).setNumberFormat('@').setValue(sid);
      const row = { name: n, role: 'student', sid: sid };
      us.push(row); byName[nmx(n)] = row; if (sid) bySid[sid.toLowerCase()] = row;
      res.created.push({ sid: sid, name: n, pw: pw });
      canon = n;
    } else {
      // ใช้บัญชีเดิม: ไม่สร้างใหม่ และไม่แตะรหัสผ่านเดิม
      canon = String(x.name);
      if (sid && (x.sid === '' || x.sid == null)) { setSid(canon, sid); x.sid = sid; bySid[sid.toLowerCase()] = x; }
      res.existing.push(canon);
      if (how === 'sid' && n && nmx(n) !== nmx(canon)) res.notes.push('รหัส ' + sid + ' ใช้บัญชีเดิมชื่อ "' + canon + '" (ที่ใส่มาคือ "' + n + '")');
      if (it.pw && String(it.pw).trim()) res.notes.push(canon + ': มีบัญชีอยู่แล้ว ไม่เปลี่ยนรหัสผ่านตามที่ใส่มา (ใช้ปุ่มรีเซ็ตถ้าต้องการ)');
    }
    if (!mem.some(m => m.cls === String(b.cls) && nmx(m.name) === nmx(canon))) {
      sh('members').appendRow([Utilities.getUuid().slice(0, 8), b.cls, canon]);
      mem.push({ cls: String(b.cls), name: canon });
    }
  });
  return Object.assign({ ok: true }, res);
}

// ครูรีเซ็ตรหัสผ่านนักเรียนในห้องของตัวเอง
function resetpw(u, b) {
  const n = String(b.name || '');
  const ok = rows('members').some(m => String(m.name) === n && ownClass(u, m.cls));
  if (u.role !== 'teacher' || !ok) return deny();
  const pw = String(b.pw || '').trim() || pin();
  setPw(n, pw, 'set');
  return { ok: true, pw: pw };
}

// ครูสุ่มรหัสใหม่ให้นักเรียนหลายคนในห้องตัวเอง (ส่งทีละไม่เกินประมาณ 6 คน)
function resetmany(u, b) {
  if (u.role !== 'teacher' || !ownClass(u, b.cls)) return deny();
  const mem = rows('members').filter(m => m.cls === String(b.cls)).map(m => String(m.name));
  const us = rows('users'), res = [];
  (b.names || []).slice(0, 10).forEach(n => {
    n = String(n);
    if (mem.indexOf(n) < 0) return;
    const x = us.filter(y => String(y.name) === n && y.role === 'student')[0];
    if (!x) return;
    const pw = pin();
    setPw(n, pw, 'set');
    res.push({ sid: String(x.sid == null ? '' : x.sid), name: n, pw: pw });
  });
  return { ok: true, list: res };
}

// ผู้ใช้เปลี่ยนรหัสผ่านของตัวเอง
function chpw(u, b) {
  const x = rows('users').filter(y => String(y.name).toLowerCase() === u.name.toLowerCase())[0];
  const np = String(b.new || '');
  if (!x || hash(String(b.old || ''), x.salt) !== x.hash || np.length < 4)
    return { ok: false, error: 'รหัสผ่านเดิมไม่ถูกต้อง หรือรหัสใหม่สั้นกว่า 4 ตัว' };
  setPw(u.name, np, 'self'); // ผู้ใช้ตั้งเอง: ครูยังเห็นรหัสเริ่มต้นเดิม พร้อมสถานะ "เปลี่ยนเองแล้ว"
  return { ok: true };
}

// ครูลบนักเรียนออกจากห้อง (งานที่ส่งแล้วยังอยู่)
function unenroll(u, b) {
  if (u.role !== 'teacher' || !ownClass(u, b.cls)) return deny();
  const s = sh('members'), v = s.getDataRange().getValues();
  for (let i = v.length - 1; i > 0; i--) {
    if (String(v[i][1]) === String(b.cls) && String(v[i][2]) === String(b.name)) s.deleteRow(i + 1);
  }
  return { ok: true };
}

function doPost(e) {
  let lock = null, dirty = false;
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.op === 'login') return out(login(b)); // อ่านอย่างเดียว ไม่ต้องรอคิวล็อก (นักเรียนล็อกอินพร้อมกันได้)
    const w = b.op === 'register' ? {} : whoWhy(b.token), u = w.u || null;
    if (b.op !== 'register' && !u) return out({ ok: false, error: 'auth', why: w.why });
    if (b.op === 'upload') return out(upload(u, b)); // อัปโหลดช้า ไม่ต้องล็อกชีต
    if (b.op === 'getfile') return out(getfile(u, b)); // อ่านอย่างเดียว
    if (b.op === 'qcheck') return out(qcheck(u, b)); // อ่านอย่างเดียว
    lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) { lock = null; return out({ ok: false, error: 'busy', retry: true }); } // คิวแน่น: บอกให้หน้าเว็บลองใหม่ ไม่ใช่ปฏิเสธการบันทึก
    dirty = true; // ทุกคำสั่งหลังจากนี้อาจเขียนชีต → ล้างแคชตอนจบ
    if (b.op === 'register') return out(register(b));
    if (b.op === 'join') return out(join(u, b));
    if (b.op === 'roster') return out(roster(u, b));
    if (b.op === 'resetpw') return out(resetpw(u, b));
    if (b.op === 'chpw') return out(chpw(u, b));
    if (b.op === 'resetmany') return out(resetmany(u, b));
    if (b.op === 'unenroll') return out(unenroll(u, b));
    if (b.op === 'ping') return out(ping(u));
    if (b.op === 'myid') return out(myid(u));
    if (b.op === 'setav') return out(setav(u, b));
    if (b.op === 'setfbk') return out(setFbk(u, b));
    if (b.op === 'buy') return out(buy(u, b));
    if (b.op === 'equip') return out(equip(u, b));
    if (b.op === 'setteam') return out(setteam(u, b));
    if (b.op === 'dcheck') return out(dcheck(u, b));
    if (b.op === 'dpost') return out(dpost(u, b));
    if (b.op === 'xscores') return out(xscores(u, b));
    if (b.op === 'xpub') return out(xpub(u, b));
    if (b.op === 'xdel') return out(xdel(u, b));
    if (b.op === 'ddel') return out(ddel(u, b));
    if (b.op === 'qstart') return out(qstart(u, b));
    return out(write(u, b));
  } catch (err) {
    const m = String(err && err.message || err);
    return out({ ok: false, error: m, retry: /too many|timed out|timeout|rate|quota|unavailable|lock|invoked|try again|server error|internal error|service/i.test(m) }); // ข้อผิดพลาดชั่วคราวของ Google: บอกให้หน้าเว็บลองใหม่
  } finally {
    if (dirty) bumpTouched();
    if (lock) lock.releaseLock();
  }
}

// รันจากหน้า Apps Script (เลือกฟังก์ชัน debugClasses แล้วกด Run) เพื่อตรวจว่าทำไมห้องไม่แสดง ดูผลที่ Execution log
function debugClasses() {
  const code = s => Array.from(String(s)).map(ch => ch.charCodeAt(0).toString(16)).join(' ');
  Logger.log('--- classes ---');
  rows('classes').forEach(c => Logger.log(JSON.stringify(c) + ' | teacher codes: ' + code(c.teacher)));
  Logger.log('--- users (name/role) ---');
  rows('users').forEach(u => Logger.log(JSON.stringify({ name: u.name, role: u.role, sid: u.sid }) + ' | name codes: ' + code(u.name)));
}

// รันครั้งเดียวจากหน้า Apps Script (เลือก fixTeachers แล้วกด Run): ซ่อมห้องเก่าที่ชื่อครูกลายเป็น ??????
function fixTeachers() {
  const ts = rows('users').filter(u => u.role === 'teacher');
  if (ts.length !== 1) { Logger.log('มีบัญชีครู ' + ts.length + ' คน ฟังก์ชันนี้ซ่อมอัตโนมัติได้เฉพาะกรณีมีครูคนเดียว'); return; }
  const s = sh('classes'), v = s.getDataRange().getValues();
  let n = 0;
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][3]).indexOf('?') >= 0) { s.getRange(i + 1, 4).setValue(ts[0].name); n++; }
  }
  bump();
  Logger.log('ซ่อมแล้ว ' + n + ' ห้อง → ครู: ' + ts[0].name);
}

// ---------- สำรองข้อมูลอัตโนมัติ ----------
// รัน setupBackup ครั้งเดียวจากหน้า Apps Script (กด Run แล้วอนุญาตสิทธิ์) ระบบจะสำเนาชีตทุกคืนเวลา 02:00 เก็บย้อนหลัง 14 ชุด
function backupNow() {
  const it = DriveApp.getFoldersByName('ห้องเรียน-สำรองข้อมูล');
  const dir = it.hasNext() ? it.next() : DriveApp.createFolder('ห้องเรียน-สำรองข้อมูล');
  DriveApp.getFileById(ss().getId()).makeCopy('สำรอง ' + Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm'), dir);
  const files = [], fi = dir.getFiles();
  while (fi.hasNext()) files.push(fi.next());
  files.sort((x, y) => y.getDateCreated() - x.getDateCreated());
  files.slice(14).forEach(f => f.setTrashed(true));
  Logger.log('สำรองแล้ว เหลือ ' + Math.min(files.length, 14) + ' ชุด');
}
function setupBackup() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'backupNow').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupNow').timeBased().everyDays(1).atHour(2).create();
  backupNow();
  Logger.log('ตั้งสำรองข้อมูลทุกคืนแล้ว');
}

// ตรวจบัญชีซ้ำในชีต users (ชื่อซ้ำ/รหัสซ้ำ) รันจากหน้า Apps Script แล้วดู Execution log
function checkDuplicates() {
  const v = sh('users').getDataRange().getValues(), byN = {}, byS = {};
  let bad = 0;
  for (let i = 1; i < v.length; i++) {
    const n = nmx(v[i][0]), s = String(v[i][4] == null ? '' : v[i][4]).trim().toLowerCase();
    if (n) { if (byN[n]) { Logger.log('ชื่อซ้ำ: แถว ' + byN[n] + ' และ ' + (i + 1) + ' → ' + v[i][0]); bad++; } else byN[n] = i + 1; }
    if (s) { if (byS[s]) { Logger.log('รหัสซ้ำ: แถว ' + byS[s] + ' และ ' + (i + 1) + ' → ' + s); bad++; } else byS[s] = i + 1; }
  }
  Logger.log(bad ? 'พบรายการซ้ำ ' + bad + ' รายการ' : 'ไม่พบบัญชีซ้ำ ✅');
}
// รันครั้งเดียวเพื่อกำหนดรหัสครูให้ทุกคนที่ยังไม่มี (ครูคนแรก = 00000)
function setupTeacherIds() {
  const got = ensureTeacherIds(); bump();
  Logger.log(got.length ? 'กำหนดรหัสครูให้: ' + got.join(', ') : 'ครูทุกคนมีรหัสแล้ว');
}
