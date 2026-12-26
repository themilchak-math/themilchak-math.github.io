// 더밀착수학 관리자 — 부원장·소식 등 (admin.js에서 나눔, 공통 상태·도우미는 admin.js에서 가져옴)
import { ACT_UNITS } from './subjects.js';
import { CATS, MSG_MAX_FILES, TO_OPTS, catLabel, catOf, filesHtml, fmtSize, msgFilesHtml, msgQueueHtml, storageUsage, toLabel } from './board.js';
import { LEAD_REACT, LEAD_SRC, LEAD_ST } from './leads.js';
import { typingHtml } from './typing.js';
import { COURSES, D, GRADES, REL, TODAY, V, active, auth, chip, curDay, esc, famLabel, famSids, fmtD, fmtP, fthread, inviteText, isIOSdev, isOwnerMe, mLabel, memChip, memberOf, needsInvite, now, parKeys, render, smsHref, stu, stuKey, tip } from './admin.js';
import { attModal, opt } from './adm-abs.js';
import { schools } from './adm-tests.js';
import { LOGIC, STUCK, formBox, formOf, leadDelBtn } from './adm-lead.js';
import { xlModal } from './adm-roster.js';

/* ---------- 부원장 (원장님만) ---------- */
const staffInvite = x => '[더밀착수학] ' + (x.name || '') + ' 선생님, 더밀착수학 관리 앱 부원장 계정 안내드려요.\n\n▶ 설치 안내: https://themilchak-math.github.io/install.html\n가입할 때 이 번호(' + fmtP(x.phone) + ')와 원하는 비밀번호 입력 → 원장님 승인 후 이용\nPC 관리자 페이지: https://themilchak-math.github.io/admin.html';
function pStaff() {
  if (!isOwnerMe()) return '<h1>부원장</h1><section class="card"><p class="empty">원장님만 볼 수 있어요</p></section>';
  const l = D.staff;
  return '<h1>부원장 관리' + tip('승인된 부원장은 출결·숙제·수업 기록·진단·상담·소식·메시지를 써요 (진단 학생 등록 처리·삭제, 부원장 등록·앱 설정은 원장님만)') + '</h1><div class="grid2"><section class="card"><h2>부원장 등록</h2><form id="staffF" class="form"><label>이름<input id="sfN" placeholder="예: 홍길동" autocomplete="off"></label><label>휴대폰 (로그인 아이디)<input id="sfP" inputmode="numeric" placeholder="010-0000-0000"></label><button class="btn" type="submit">등록</button></form><p class="sub">등록 → [문자 앱 열기]로 안내 → 부원장님이 이 번호로 가입 → 여기서 [승인]</p></section>' +
    '<section class="card"><h2>부원장 목록</h2>' + (l.length ? '<table><tbody>' + l.map(x => '<tr><td><b>' + esc(x.name || '') + '</b><div class="sub">' + esc(fmtP(x.phone)) + '</div></td><td>' + (x.st === 'ok' ? chip('사용 중', 'ok') : x.st === 'pending' ? chip('승인 대기', 'warn') : chip('미가입')) + '</td><td class="r">' + (x.st === 'pending' ? '<button class="btn xs ghost" data-a="stRej" data-id="' + x.id + '">거절</button> <button class="btn xs" data-a="stOk" data-id="' + x.id + '">승인</button> ' : '') + (x.st === 'none' ? '<a class="btn xs" href="' + esc('sms:' + x.phone + (isIOSdev() ? '&' : '?') + 'body=' + encodeURIComponent(staffInvite(x))) + '">문자 앱 열기</a> <button class="btn xs ghost" data-a="stCopy" data-id="' + x.id + '">문구 복사</button> ' : '') + '<button class="btn xs ghost danger" data-a="stDel" data-id="' + x.id + '">삭제</button></td></tr>').join('') + '</tbody></table>' : '<p class="empty">등록된 부원장이 없어요</p>') + '</section></div>';
}
function pNotice() {
  const own = isOwnerMe(); const cats = own ? CATS : CATS.filter(c => c[0] !== 'notice'); const f = V.bcat || 'all';
  const list = [...D.notices].filter(n => f === 'all' || catOf(n) === f).sort((a, b) => (!!b.pin - !!a.pin) || ((b.at || '') > (a.at || '') ? 1 : (b.at || '') < (a.at || '') ? -1 : 0) || ((b.ts || 0) - (a.ts || 0)));
  const canDel = n => own || catOf(n) !== 'notice';
  if (!V.usage && !V.usageLoad) { V.usageLoad = 1; storageUsage(auth).then(u => { V.usage = u; render(); }).catch(() => { V.usage = { err: 1 }; render(); }); }
  const us = V.usage && !V.usage.err && typeof V.usage.bytes === 'number' ? '<p class="sub" style="margin-top:10px">저장소 ' + fmtSize(V.usage.bytes) + ' / 무료 10GB 사용 중 (' + V.usage.n + '개 파일)</p>' : V.usage ? '<p class="sub" style="margin-top:10px;color:var(--acc)">파일 저장소에 연결하지 못했어요 (사진·파일 첨부 불가, 드라이브 링크는 가능)</p>' : '';
  const gs = GRADES.filter(g => active().some(x => x.grade === g));
  const toOpts = TO_OPTS.map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join('');
  const q = V.bf || [], ql = V.bl || [];
  const ed = V.bEdit && D.notices.find(n => n.id === V.bEdit); const qk = ed ? (V.bKeep || []) : [];
  const form = '<section class="card' + (ed ? ' hl' : '') + '"><h2>' + (ed ? '✏️ 글 수정 <button type="button" class="btn xs ghost" data-a="bEditX">수정 취소</button>' : '글쓰기') + ' <span class="sub">' + (ed ? '' : own ? '원장님·부원장만 쓸 수 있어요' : '공지는 원장님만 · 자료실·앨범·가정통신문은 부원장도') + '</span></h2><form id="bF" class="form">' +
    '<div class="row2"><label>말머리<select id="bCat">' + cats.map(c => '<option value="' + c[0] + '">' + c[1] + '</option>').join('') + '</select></label><label>보는 사람<select id="bTo">' + toOpts + '</select></label></div>' +
    '<label>날짜 <span class="sub">비워 두면 오늘(' + fmtD(TODAY) + ')</span><input type="date" id="bD"></label><input id="bT" placeholder="제목"><textarea id="bB" rows="6" placeholder="내용"></textarea>' +
    '<div class="bar" style="margin:0"><label class="btn ghost sm" style="cursor:pointer">📎 사진·파일 추가<input type="file" id="bFile" multiple hidden></label><span class="sub">여기로 끌어다 놓아도 돼요 · 사진은 자동으로 줄여서 올려요 · 파일 하나 50MB까지</span></div>' +
    (qk.length ? '<ul class="bq">' + qk.map((x, i) => '<li>' + (x.img ? '🖼️' : '📎') + ' <span class="n">' + esc(x.name) + '</span><span class="sub">' + fmtSize(x.size || 0) + ' · 올린 파일</span><button type="button" class="btn xs ghost" data-a="bkDel" data-id="' + i + '" title="이 첨부 빼기">×</button></li>').join('') + '</ul>' : '') +
    (q.length ? '<ul class="bq">' + q.map((x, i) => '<li>' + (/^image\//.test(x.type) ? '🖼️' : '📎') + ' <span class="n">' + esc(x.name) + '</span><span class="sub">' + fmtSize(x.size) + '</span><button type="button" class="btn xs ghost" data-a="bfDel" data-id="' + i + '">×</button></li>').join('') + '</ul>' : '') +
    '<div class="bar" style="margin:0"><input id="bLn" placeholder="링크 이름 (예: 2학기 기출 모음)" style="flex:1;min-width:0"><input id="bLu" placeholder="구글 드라이브 링크 붙여넣기" style="flex:2;min-width:0"><button type="button" class="btn sm ghost" data-a="blAdd">+ 링크</button></div>' +
    '<p class="sub" style="margin:0">드라이브 파일 → 공유 → 일반 액세스를 <b>링크가 있는 모든 사용자</b>로 → 링크 복사 (큰 파일·동영상은 이렇게)</p>' +
    (ql.length ? '<ul class="bq">' + ql.map((x, i) => '<li>🔗 <span class="n">' + esc(x.name) + '</span><button type="button" class="btn xs ghost" data-a="blDel" data-id="' + i + '">×</button></li>').join('') + '</ul>' : '') +
    '<div class="bar" style="margin:0;gap:16px"><label class="sw"><input type="checkbox" id="bNoti" checked> 🔔 알림 보내기</label>' + (own ? '<label class="sw"><input type="checkbox" id="bPin"> 상단 고정</label>' : '') + '</div>' +
    '<button class="btn" type="submit"' + (V.bBusy ? ' disabled' : '') + '>' + esc(V.bBusy || (ed ? '수정 저장' : '올리기')) + '</button></form>' + us + '</section>';
  const pills = '<div class="bar" style="margin:0 0 10px">' + [['all', '전체']].concat(CATS).map(c => '<button class="btn sm ' + (f === c[0] ? '' : 'ghost') + '" data-a="bcat" data-v="' + c[0] + '">' + c[1] + '</button>').join('') + '</div>';
  const items = list.map(n => '<div class="notice"><div><span class="bcat">' + catLabel(catOf(n)) + '</span>' + (n.pin ? chip('고정', 'bad') + ' ' : '') + '<b>' + esc(n.title) + '</b> <span class="sub">' + fmtD(n.at) + (n.byName ? ' · ' + esc(n.byName) : '') + ' · ' + esc(toLabel(n, x => (stu(x) || {}).name)) + ' · 읽음 ' + (n.reads || []).length + '명</span></div>' + (n.body ? '<p>' + esc(n.body) + '</p>' : '') + filesHtml(n, esc) + (canDel(n) ? '<button class="btn xs ghost" data-a="editN" data-id="' + n.id + '">수정</button> <button class="btn xs ghost danger" data-a="delN" data-id="' + n.id + '">삭제</button>' : '') + '</div>').join('');
  return '<h1>소식' + tip('공지·자료실·앨범·가정통신문 · 학생·학부모 앱의 소식 탭에 보여요') + '</h1><div class="grid2">' + form + '<section class="card"><h2>올린 글</h2>' + pills + (items || '<p class="empty">아직 글이 없어요</p>') + '</section></div>';
}

// 시스템 자동 알림 말풍선 (원장님이 직접 보낸 메시지와 구분)
// 읽음/안 읽음: 파란 말풍선 안에서도 잘 보이게 흰 바탕 작은 딱지로
const rdTag = m => ' <span style="display:inline-block;margin-left:4px;padding:1px 7px;border-radius:9px;background:#fff;border:1px solid ' + (m.r ? '#bfe5cc;color:#1f9d55' : '#f5c2c3;color:#e5484d') + ';font-weight:700;font-size:11px;line-height:1.5">' + (m.r ? '읽음' : '안 읽음') + '</span>';
function sysHtml(m) { const x = /^\[([^\]]+)\]\s*/.exec(m.t || ''); const ttl = x ? x[1] : '알림'; const body = x ? m.t.slice(x[0].length) : (m.t || '');
  return '<div class="m sys"><span class="sl">🔔 더밀착수학 자동 알림</span><b>' + esc(ttl) + '</b>' + esc(body) + '<small>' + esc((m.at || '').slice(5)) + rdTag(m) + '</small></div>'; }
// 아직 안 읽은 내 메시지: 원장님(부원장)이 직접 보낸 것 중 상대가 아직 안 읽은 것 (자동 알림 제외)
const agoTxt = ts => { const m = Math.max(0, Math.round((now() - (ts || 0)) / 6e4)); return m < 1 ? '방금' : m < 60 ? m + '분 전' : m < 1440 ? Math.round(m / 60) + '시간 전' : Math.round(m / 1440) + '일 전'; };
function unreadMine() {
  const by = {}; Object.values(D.threads || {}).forEach(t => t.forEach(m => { if (m.f !== 't' || m.r || m.del) return; const [sid, r] = (m.th || '').split('|'); const s = stu(sid); if (!s || s.left) return; (by[m.th] || (by[m.th] = { k: m.th, sid, r, l: [] })).l.push(m); }));
  return Object.values(by).map(g => (g.l.sort((a, b) => (a.ts || 0) - (b.ts || 0)), g)).sort((a, b) => (a.l[0].ts || 0) - (b.l[0].ts || 0));
}
function unreadCard() {
  const l = unreadMine(); if (!l.length) return '';
  const n = l.reduce((a, g) => a + g.l.length, 0); const open = V.urOpen !== false;
  return '<section class="card" style="margin-bottom:12px"><h2 style="display:flex;align-items:center;gap:8px;margin:0' + (open ? ' 0 8px' : '') + '">📭 아직 안 읽은 내 메시지 <span class="badge" style="position:static">' + n + '</span><span class="sub" style="font-weight:400">' + l.length + '곳 · 오래된 순</span><button class="btn xs ghost" style="margin-left:auto" data-a="urTg">' + (open ? '접기' : '펼치기') + '</button></h2>' +
    (open ? '<table><tbody>' + l.map(g => { const m = g.l[g.l.length - 1], f = g.l[0]; return '<tr data-a="open" data-v="' + esc(g.k) + '" style="cursor:pointer"><td style="white-space:nowrap"><b>' + esc(g.r !== 'student' ? famLabel(g.sid, REL[g.r]) : stu(g.sid).name + ' 학생') + '</b></td><td class="ell" style="max-width:520px">' + esc(String(m.t || '').replace(/\n/g, ' ').slice(0, 80)) + (g.l.length > 1 ? ' <span class="sub">외 ' + (g.l.length - 1) + '개</span>' : '') + '</td><td style="white-space:nowrap" class="sub">' + agoTxt(f.ts) + (now() - (f.ts || 0) > 864e5 ? ' <b style="color:var(--bad)">· 하루 넘음</b>' : '') + '</td><td class="r"><button class="btn xs ghost" data-a="open" data-v="' + esc(g.k) + '">대화 열기</button></td></tr>'; }).join('') + '</tbody></table><p class="sub" style="margin:6px 0 0">30분 간격으로 두 번까지 다시 알림이 가요. 그래도 안 읽으면 전화로 연락해 보세요.</p>' : '') + '</section>';
}
function pMsg() {
  const keys = []; // 학부모 대화는 가족마다 한 줄 (재원 중인 형제 가운데 이름순 첫째 차례에 넣어요 · 방 이름은 parKeys가 그 보호자가 읽을 수 있는 방으로 골라 줘요)
  active().forEach(s => { keys.push(...stuKey(s.id)); if (famSids(s.id).filter(x => !stu(x).left)[0] === s.id) keys.push(...parKeys(s.id)); });
  const items = keys.map(k => { const t = fthread(k); const last = t[t.length - 1]; return { k, last, un: t.filter(m => m.f === 'o' && !m.r).length }; }).sort((a, b) => ((b.last ? b.last.ts : 0) - (a.last ? a.last.ts : 0)));
  const nameK = k => { const [sd, rr] = k.split('|'); return rr !== 'student' ? famLabel(sd, REL[rr]) : stu(sd).name + ' 학생'; };
  // 닫은 대화: 목록에서만 숨김(내용 그대로). [+ 새 대화 시작]에서 다시 열거나, 상대가 새 메시지를 보내면 다시 나타나요
  const hidT = k => (D.hid || {})[k] || 0; const isHid = i => hidT(i.k) && i.k !== V.chat && !fthread(i.k).some(m => m.f === 'o' && (m.ts || 0) > hidT(i.k));
  const empty = items.filter(i => (!i.last || isHid(i)) && i.k !== V.chat);
  const isP = i => i.k.split('|')[1] !== 'student'; const og = (lab, l) => l.length ? '<optgroup label="' + lab + '">' + l.map(i => '<option value="' + esc(i.k) + '">' + esc(nameK(i.k)) + '</option>').join('') + '</optgroup>' : '';
  const newSel = empty.length ? '<select id="newChat" style="width:100%;margin-bottom:6px"><option value="">+ 새 대화 시작…</option>' + og('학부모', empty.filter(isP)) + og('학생', empty.filter(i => !isP(i))) + '</select>' : '';
  // 학부모 / 학생 나눠 보기 (전체에서는 두 묶음으로)
  const mf = V.mf || 'all'; const shownAll = items.filter(i => (i.last && !isHid(i)) || i.k === V.chat); const unOf = l => l.reduce((a, i) => a + i.un, 0);
  const pL = shownAll.filter(isP), sL = shownAll.filter(i => !isP(i));
  const pill = (v, lab, l) => '<button class="btn sm ' + (mf === v ? '' : 'ghost') + '" data-a="mf" data-v="' + v + '">' + lab + ' ' + l.length + (unOf(l) ? ' <span class="badge" style="position:static;margin-left:2px">' + unOf(l) + '</span>' : '') + '</button>';
  const pills = '<div class="bar" style="margin:0 0 8px;gap:4px;flex-wrap:nowrap">' + pill('all', '전체', shownAll) + pill('parent', '학부모', pL) + pill('student', '학생', sL) + '</div>';
  const row = i => { const [sid, r] = i.k.split('|'); const s = stu(sid); return '<button class="th' + (V.chat === i.k ? ' on' : '') + '" data-a="open" data-v="' + esc(i.k) + '"><b>' + esc(r !== 'student' ? famLabel(sid, REL[r]) : s.name + ' 학생') + '</b>' + (i.un ? '<span class="badge">' + i.un + '</span>' : '') + '<span class="sub ell">' + (i.last ? esc((i.last.del ? '(삭제됨) ' : '') + i.last.t) : '새 대화') + '</span><span class="thx" data-a="hideTh" data-v="' + esc(i.k) + '" title="목록에서 닫기 (대화 내용은 남아요)">×</span></button>'; };
  const hd = (lab, l) => '<div class="sub" style="font-weight:700;margin:10px 4px 4px">' + lab + ' · ' + l.length + '</div>';
  const list = pills + (mf === 'parent' ? (pL.map(row).join('') || '<p class="empty">학부모 대화가 없어요</p>') : mf === 'student' ? (sL.map(row).join('') || '<p class="empty">학생 대화가 없어요</p>') : (pL.length ? hd('👪 학부모', pL) + pL.map(row).join('') : '') + (sL.length ? hd('🎒 학생', sL) + sL.map(row).join('') : ''));
  let chat = '<p class="empty">왼쪽에서 대화를 고르세요</p>';
  if (V.chat) {
    const [sid, r] = V.chat.split('|'); const s = stu(sid); const t = fthread(V.chat);
    const mx = m => m.id ? '<button class="mx" data-a="msgDel" data-id="' + m.id + '" title="이 메시지 삭제 (상대방 화면에서도 사라져요)">×</button>' : '';
    chat = '<h2 style="display:flex;align-items:center;gap:8px">' + esc(r !== 'student' ? famLabel(sid, REL[r]) : (s ? s.name : '') + ' 학생') + (t.length ? '<button class="btn xs ghost danger" style="margin-left:auto" data-a="chatDel">대화 삭제</button>' : '') + '</h2><div class="chat" id="chatBody">' + (t.length ? t.map(m => m.f === 's' ? sysHtml(m).replace('<div class="m sys">', '<div class="m sys">' + mx(m)) : '<div class="m ' + (m.f === 't' ? 'me' : 'you') + (m.del ? ' deld' : '') + '">' + mx(m) + (m.del ? '<span class="delt">🗑 보낸 사람이 삭제한 메시지' + (m.delAt ? ' · ' + new Date(m.delAt).toTimeString().slice(0, 5) + ' 삭제' : '') + '</span>' : '') + (m.fa ? '' : esc(m.t)) + msgFilesHtml(m, esc) + '<small>' + esc((m.at || '').slice(5)) + (m.f === 't' ? rdTag(m) : '') + '</small></div>').join('') : '<p class="empty">첫 메시지를 보내보세요</p>') + typingHtml('m') + '</div><div id="msgFq">' + msgQueueHtml(V.mFiles, esc) + '</div><form id="sendF" class="send"><label class="mattach" title="사진·파일 첨부 (최대 ' + MSG_MAX_FILES + '개, 사진은 붙여넣기도 돼요)">📎<input type="file" id="msgF" multiple hidden></label><input id="msgIn" placeholder="메시지 입력 후 Enter · 사진은 Ctrl+V로 붙여넣기" autocomplete="off"><button class="btn" type="submit"' + (V.mBusy ? ' disabled' : '') + '>' + (V.mBusy ? esc(V.mBusy) : '전송') + '</button></form>';
  }
  return '<div class="msgw"><h1>메시지</h1>' + unreadCard() + '<div class="msgs"><section class="card tl">' + newSel + (shownAll.length ? list : '<p class="empty">아직 대화가 없어요</p>') + '</section><section class="card cv">' + chat + '</section></div></div>';
}

function modalHtml() {
  if (V.modal === 'xl' && V.xl) return xlModal();
  if (V.modal === 'att') return attModal();
  if (V.modal === 'stu') {
    const s = V.editId ? stu(V.editId) : null;
    const ph = rel => { const m = s && memberOf(s.id, rel); const lock = m && m.st !== 'none'; return '<label>' + REL[rel] + ' 휴대폰' + (lock ? ' <span class="sub">(' + (m.st === 'ok' ? '연결됨' : m.st === 'pending' ? '승인 대기' : '차단') + ' · 바꾸려면 차단 후 새로 등록)</span>' : '') + '<input id="p_' + rel + '" inputmode="numeric" placeholder="없으면 비워두세요" value="' + esc(m ? fmtP(m.phone) : '') + '"' + (lock ? ' disabled' : '') + '></label>'; };
    return '<div class="mbg" data-a="close"><form class="modal" id="stuF"><h2>' + (s ? esc(s.name) + ' 정보 수정' : '학생 등록') + '</h2><label>학생 이름<input id="sN" value="' + esc(s ? s.name : '') + '"></label><div class="row2"><label>학년<select id="sG">' + GRADES.map(g => opt(g, s ? s.grade : '중2')).join('') + '</select></label></div><label>학교 (선택)<input id="sSc" list="sScL" value="' + esc(s ? (s.school || '') : '') + '" placeholder="예: 동탄중" autocomplete="off"><datalist id="sScL">' + schools().map(x => '<option value="' + esc(x) + '">').join('') + '</datalist></label>' + (s ? '<label>현재 과정<select id="sC">' + COURSES.map(c => opt(c, s.course)).join('') + '</select></label>' : '') + ph('student') + ph('father') + ph('mother') +
      '<p class="sub">가족이 이 번호로 가입하면 승인 요청이 와요. 형제는 같은 부모 번호로 등록하면 이미 가입한 부모님 계정에 자동 연결돼요.</p><div class="mf">' + (s ? '<button type="button" class="btn ghost danger" data-a="leave" data-id="' + s.id + '">퇴원 처리</button>' : '') + '<span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">취소</button><button class="btn" type="submit">저장</button></div></form></div>';
  }
  if (V.modal === 'act') {
    const day = curDay(); const at = D.att[day] || {}; const came = x => at[x.id] && at[x.id].st !== '결석'; const l = [...active()].sort((x, y) => (came(y) - came(x)) || x.name.localeCompare(y.name, 'ko'));
    return '<div class="mbg" data-a="close"><div class="modal"><h2>🎬 다 같이 특별활동 <span class="sub">' + fmtD(day) + '</span></h2><p class="sub">영화 관람·소풍처럼 수업 대신 한 날, 고른 학생 모두에게 한 번에 기록해요. 진도·비중은 따로 안 적어요.</p>' +
      '<label>오늘 한 활동<select id="actU">' + ACT_UNITS.map(u => opt(u, ACT_UNITS[0])).join('') + opt('__x', null, '직접 입력…') + '</select></label><input id="actX" placeholder="직접 입력할 때만 (예: 과학관 견학)" style="margin-top:6px">' +
      '<label>메모 (선택)<input id="actM" placeholder="예: 시험 끝나고 다 같이 영화 \'위키드\' 봤어요"></label>' +
      '<div style="margin:8px 0"><b>학생</b> <span class="sub">오늘 등원한 학생이 미리 체크돼 있어요</span><div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:6px">' + l.map(x => '<label class="sw" style="gap:6px;margin:0"><input type="checkbox" name="actS" value="' + x.id + '"' + (came(x) ? ' checked' : '') + '>' + esc(x.name) + '</label>').join('') + '</div></div>' +
      '<label class="sw" style="justify-content:flex-start;gap:8px"><input type="checkbox" id="actSh" checked> 학부모·학생에게 공유 (하원 알림에 함께 가요)</label>' +
      '<div class="mf"><span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">닫기</button><button type="button" class="btn" data-a="actSave">기록 저장</button></div></div></div>';
  }
  if (V.modal === 'invite') {
    const list = D.members.filter(m => (V.inviteSids || []).includes(m.sid) && needsInvite(m)).sort((a, b) => (V.inviteSids.indexOf(a.sid) - V.inviteSids.indexOf(b.sid)) || ['student', 'father', 'mother'].indexOf(a.rel) - ['student', 'father', 'mother'].indexOf(b.rel));
    const pv = [list.find(m => m.st === 'none'), list.find(m => m.st === 'ok')].filter(Boolean);
    return '<div class="mbg" data-a="close"><div class="modal wide"><h2>가입·알림 안내 보내기</h2><p class="sub">아직 가입 안 한 사람에게는 <b>가입 안내</b>, 가입했지만 알림이 꺼진 사람에게는 <b>알림 켜기 안내</b>가 가요. 이미 다 된 사람은 목록에 안 나와요.<br><b>[카톡으로 보내기]</b>를 누르면 카카오톡 공유 창이 열려요 → 받을 사람(친구·채팅방)을 고르고 보내기. 처음 한 번은 카카오 계정 로그인이 필요해요. 문자로 보내려면 [QR]을 폰 카메라로 찍거나, 폰에서 [문자 앱 열기]를 누르세요.</p>' +
      (list.length ? '<table><tbody>' + list.map(m => '<tr><td><b>' + esc(mLabel(m)) + '</b><div class="sub">' + esc(fmtP(m.phone)) + '</div></td><td>' + memChip(m) + '<div class="sub" style="margin-top:3px">' + (m.st === 'ok' ? '→ 알림 켜기 안내' : '→ 가입 안내') + '</div></td><td class="r" style="white-space:nowrap"><button class="btn xs" data-a="invKakao" data-id="' + m.id + '" style="background:#FEE500;color:#191919;border-color:#FEE500">카톡으로 보내기</button> <a class="btn xs ghost" href="' + esc(smsHref(m)) + '">문자 앱 열기</a> <button class="btn xs ghost" data-a="invQR" data-id="' + m.id + '">' + (V.invQR === m.id ? 'QR 닫기' : 'QR') + '</button> <button class="btn xs ghost" data-a="invCopy" data-id="' + m.id + '">문구 복사</button></td></tr>' + (V.invQR === m.id ? '<tr><td colspan="3" style="text-align:center"><div id="invQRBox" style="display:inline-block;padding:14px;background:#fff;border:1px solid var(--line);border-radius:14px"></div><p class="sub">폰 기본 카메라로 찍으세요 → 뜨는 알림을 누르면 문자 화면이 열려요</p></td></tr>' : '')).join('') + '</tbody></table>' : '<p class="empty">보낼 번호가 없어요</p>') +
      pv.map(m => '<details style="margin-top:8px"><summary class="sub">' + (m.st === 'ok' ? '알림 켜기 안내' : '가입 안내') + ' 문구 미리보기</summary><pre style="white-space:pre-wrap;font:inherit;background:var(--soft);padding:10px;border-radius:10px">' + esc(inviteText(m)) + '</pre></details>').join('') + '<div class="mf"><span style="flex:1"></span><button type="button" class="btn" data-a="close">닫기</button></div></div></div>';
  }
  if (V.modal === 'smsqr' && V.smsQR) return '<div class="mbg" data-a="close"><div class="modal"><h2>💬 ' + esc(V.smsQR.who) + '께 ' + esc(V.smsQR.what || '') + '문자 보내기</h2><p class="sub">PC에서는 문자를 바로 보낼 수 없어요. <b>폰 기본 카메라로 아래 QR을 찍으면</b> 번호(' + esc(fmtP(V.smsQR.ph)) + ')와 링크가 채워진 문자 화면이 열려요 → [보내기]. 관리자 페이지를 폰에서 열면 버튼 한 번에 문자 화면으로 바로 가요.</p><div style="text-align:center"><div id="smsQRBox" style="display:inline-block;padding:12px;background:#fff;border:1px solid var(--line);border-radius:14px"></div></div><details style="margin-top:8px"><summary class="sub">보내는 문구</summary><pre style="white-space:pre-wrap;font:inherit;background:var(--soft);padding:10px;border-radius:10px">' + esc(V.smsQR.txt) + '</pre></details><div class="mf"><span style="flex:1"></span><button type="button" class="btn ghost" data-a="smsCopy">문구 복사</button><button type="button" class="btn" data-a="close">닫기</button></div></div></div>';
  if (V.modal === 'leadQ') {
    const l = D.leads.find(x => x.id === V.editId); if (!l) return '';
    const inp = (id, v, ph, ex) => '<input id="' + id + '" value="' + esc(v || '') + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + (ex || '') + '>';
    const f = formOf(l); const yn = (ok, t) => chip(t + (ok ? ' ✓' : ' 없음'), ok ? 'ok' : '');
    return '<div class="mbg" data-a="close"><form class="modal wide" id="leadQF"><h2>📝 ' + esc(l.name) + ' 오늘 상담 결과</h2>' +
      '<div class="bar" style="margin:0 0 6px;flex-wrap:wrap;gap:6px"><span class="sub">오늘 상담에서 받은 것</span>' + yn(f && f.student, '학생 설문') + yn(f && f.parent, '학부모 설문') + '<span class="sub">· 테스트는 아래 ① 칸을 적으면 들어가요</span></div>' +
      '<p class="sub" style="margin:0 0 8px">설문+테스트, 설문만, 테스트만 — <b>어떤 상담이든 이 창 하나</b>로 적어요. 보고서는 같은 양식으로 만들어지고, <b>테스트를 안 봤으면 ① 칸을 비워 두세요</b>(보고서에서 테스트 결과가 빠져요). 설문 답이 있으면 어머님·아이 비교가 자동으로 들어가요. [저장하고 보내기] → 보고서 화면 위쪽 [💬 문자로 보내기]로 어머님(' + esc(fmtP(l.pMother || l.pFather || '') || '번호 없음') + ')께 보내면, <b>보고서 맨 아래에서 바로 입학신청서</b>를 작성하실 수 있어요.</p>' +
      '<div class="row2"><label>학생 이름 <span class="sub" style="font-weight:400">(보고서에 나와요)</span>' + inp('ldN', l.name, '예: 홍길동') + '</label><label>학년<select id="ldG">' + GRADES.map(g => opt(g, l.grade || '중1')).join('') + '</select></label></div>' +
      '<div class="row2"><label>어머님 번호' + inp('p_ldM', fmtP(l.pMother || ''), '010-0000-0000', ' inputmode="numeric"') + '</label><label>아버님 번호' + inp('p_ldF', fmtP(l.pFather || ''), '010-0000-0000', ' inputmode="numeric"') + '</label></div>' +
      '<p class="sub" style="margin:-2px 0 6px">보고서 문자는 어머님 번호로, 없으면 아버님 번호로 가요.</p>' +
      '<div class="row2"><label>진단 날짜<input type="date" id="ldD" value="' + esc(l.date || TODAY) + '"></label><label>학교 (선택)' + inp('ldS', l.school, '예: 한백중') + '</label></div>' +
      testFields(l, inp) +
      '<h3 style="margin:14px 0 6px">대화 상담 <span class="sub" style="font-weight:400">(원장님만 봐요 · 보고서에 안 나와요)</span></h3>' +
      '<label>상담 메모<textarea id="ldM" rows="2" placeholder="어머님 고민, 다니는 학원, 원하는 요일, 비용 이야기 등">' + esc(l.memo || '') + '</textarea></label>' +
      '<div class="row2"><label>학부모 반응<select id="ldRe">' + LEAD_REACT.map(x => opt(x, l.react || '', x || '-')).join('') + '</select></label><label>다음 연락할 날<input type="date" id="ldNx" value="' + esc(l.next || '') + '"></label></div>' +
      '<div class="mf"><span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">닫기</button><button class="btn ghost" type="submit">저장만</button><button class="btn" type="submit" data-go="1">저장하고 보내기 →</button></div></form></div>';
  }
  if (V.modal === 'lead') {
    const l = D.leads.find(x => x.id === V.editId) || { st: 'booked', date: '', src: LEAD_SRC[0], grade: '중1' };
    const inp = (id, v, ph, ex) => '<input id="' + id + '" value="' + esc(v || '') + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + (ex || '') + '>';
    if (!V.editId) { const sb = V.sibOf ? D.leads.find(x => x.id === V.sibOf) || {} : {}; // 👥 형제·쌍둥이 추가: 번호·학년·학교·날짜를 그대로 채워요
      return '<div class="mbg" data-a="close"><form class="modal" id="leadF" oninput="__leadV(this)"><h2>' + (sb.name ? '👥 ' + esc(sb.name) + ' 형제·쌍둥이 추가' : '진단 예약 · 방문 상담') + '</h2>' +
      '<div class="row2"><label><span>학생 이름 <i style="color:var(--acc);font-style:normal">*</i></span>' + inp('ldN', '', '예: 홍길동', ' autocomplete="off"') + '</label><label><span>학년 <i style="color:var(--acc);font-style:normal">*</i></span><select id="ldG">' + GRADES.map(g => opt(g, sb.grade || '중1')).join('') + '</select></label></div>' +
      '<div class="row2"><label><span>어머님 번호 <i style="color:var(--acc);font-style:normal">*</i></span>' + inp('p_ldM', fmtP(sb.pMother || ''), '010-0000-0000', ' inputmode="numeric" name="p_ldM"') + '</label><label><span>학생 번호 <i style="color:var(--acc);font-style:normal">*</i></span>' + inp('p_ldP', '', '010-0000-0000', ' inputmode="numeric" name="p_ldP"') + '</label></div>' +
      '<label>어떻게 알고 왔나요<select id="ldSrc">' + LEAD_SRC.map(x => opt(x, sb.src || LEAD_SRC[0])).join('') + '</select></label>' +
      '<div class="row2"><label>진단 날짜<input type="date" id="ldD" value="' + esc(sb.date || TODAY) + '"></label><label>시간 (선택)<input type="time" id="ldT" step="1800" value="' + esc(sb.time || '') + '"></label></div>' +
      '<p class="sub" style="margin:6px 0 0"><i style="color:var(--acc);font-style:normal">*</i> 필수 · 어머님·학생 번호로 설문 링크를 문자로 바로 보내요. 학교·연락처·주소·생년월일은 상담 날 학부모님이 태블릿 입학신청서에 직접 적으시고, [등록 처리] 때 학생명부로 넘어가요.<br><b>설문 없이 테스트 + 대화 상담만</b> 했다면 이름·어머님 번호만 적고 [⚡ 테스트 결과 적기]를 누르세요 (학생 번호 없어도 돼요).</p>' +
      '<div class="mf" style="flex-wrap:wrap"><span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">닫기</button><button class="btn ghost" type="submit" disabled>예약만 저장</button><button class="btn ghost" type="submit" data-quick="1" data-need="m" disabled>⚡ 테스트 결과 적기 →</button><button class="btn" type="submit" data-go="1" disabled>저장하고 바로 상담 시작 →</button></div></form></div>'; }
    return '<div class="mbg" data-a="close"><form class="modal wide" id="leadF"><h2>🔎 ' + esc(l.name) + ' 진단 기록</h2>' +
      '<div class="row2"><label>학생 이름' + inp('ldN', l.name, '예: 홍길동') + '</label><label>학년<select id="ldG">' + GRADES.map(g => opt(g, l.grade)).join('') + '</select></label></div>' +
      '<div class="row2"><label>학교' + inp('ldS', l.school, '예: 치동중') + '</label><label>어떻게 알고 왔나요<select id="ldSrc">' + LEAD_SRC.map(x => opt(x, l.src)).join('') + '</select></label></div>' +
      '<div class="row2"><label>어머님 번호' + inp('p_ldM', fmtP(l.pMother || ''), '010-0000-0000', ' inputmode="numeric"') + '</label><label>아버님 번호' + inp('p_ldF', fmtP(l.pFather || ''), '010-0000-0000', ' inputmode="numeric"') + '</label></div>' +
      '<div class="row2"><label>학생 번호 (선택)' + inp('p_ldP', fmtP(l.pStudent || ''), '010-0000-0000', ' inputmode="numeric"') + '</label><label>상태<select id="ldSt">' + LEAD_ST.filter(x => x[0] !== 'enrolled' || l.st === 'enrolled').map(([v, t]) => opt(v, l.st, t)).join('') + '</select></label></div>' +
      '<div class="row2"><label>진단 날짜<input type="date" id="ldD" value="' + esc(l.date || '') + '"></label><label>시간<input type="time" id="ldT" step="1800" value="' + esc(l.time || '') + '"></label></div>' +
      (V.editId ? formBox(l) : '') +
      testFields(l, inp) +
      '<label>상담 메모<textarea id="ldM" rows="3" placeholder="학부모님 고민, 다니는 학원, 원하는 점, 비용 이야기 등">' + esc(l.memo || '') + '</textarea></label>' +
      '<div class="row2"><label>학부모 반응<select id="ldRe">' + LEAD_REACT.map(x => opt(x, l.react || '', x || '-')).join('') + '</select></label><label>다음 연락할 날<input type="date" id="ldNx" value="' + esc(l.next || '') + '"></label></div>' +
      '<p class="sub" style="margin:6px 0 0">진단을 마치고 결과를 적으면 상태가 자동으로 "진단 완료"가 돼요. 다음 연락할 날이 되면 대시보드에 떠요.</p>' +
      '<div class="mf">' + (V.editId ? leadDelBtn(l, '') : '') + '<span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">닫기</button><button class="btn" type="submit">저장</button></div></form></div>';
  }
  if (V.modal === 'bulk') {
    const b = V.bulk;
    return '<div class="mbg" data-a="close"><form class="modal wide" id="bulkF"><h2>엑셀에서 여러 명 붙여넣기</h2><p class="sub">엑셀에서 아래 순서로 열을 맞춰 복사(Ctrl+C)한 뒤 아래 칸에 붙여넣기(Ctrl+V) 하세요. 첫 줄이 제목이면 자동으로 건너뛰어요.<br><b>이름 · 학년(초4~고3) · 학생 번호 · 아버님 번호 · 어머님 번호 · 학교(선택)</b></p><textarea id="bulkIn" rows="7" placeholder="홍길동	중2	010-1111-2222	010-3333-4444	010-5555-6666"></textarea><button type="button" class="btn ghost" data-a="bulkCheck">미리보기</button>' +
      (b ? '<table><thead><tr><th>이름</th><th>학년</th><th>학생</th><th>아버님</th><th>어머님</th><th>학교</th><th>확인</th></tr></thead><tbody>' + b.map(r => '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.grade) + '</td><td>' + esc(fmtP(r.student)) + '</td><td>' + esc(fmtP(r.father)) + '</td><td>' + esc(fmtP(r.mother)) + '</td><td>' + esc(r.school || '') + '</td><td>' + (r.err ? chip(r.err, 'bad') : chip('등록 가능', 'ok')) + '</td></tr>').join('') + '</tbody></table>' : '') +
      '<div class="mf"><span style="flex:1"></span><button type="button" class="btn ghost" data-a="close">취소</button><button class="btn" type="submit"' + (b && b.some(r => !r.err) ? '' : ' disabled') + '>' + (b ? b.filter(r => !r.err).length + '명 등록' : '등록') + '</button></div></form></div>';
  }
  return '';
}


// 진단 테스트 결과 칸 (기록 창 · 바로 보고서 창 공통)
function testFields(l, inp) {
  return '<h3 style="margin:14px 0 6px">① 진단 테스트 <span class="sub" style="font-weight:400">(테스트를 안 봤으면 비워 두세요 → 보고서에서 빠져요)</span></h3>' +
    '<div class="row2"><label>응시 과정' + inp('ldCo', l.course, '예: 중2-1 전 범위') + '</label><label>현재 수준·진도' + inp('ldLv', l.level, '예: 중2-1 마무리, 연산 실수 잦음') + '</label></div>' +
    '<div class="row3" style="grid-template-columns:1fr 1fr 1fr"><label>득점 / 문항' + inp('ldSc', l.score, '예: 18/25') + '</label><label>점수' + inp('ldPts', l.pts, '예: 72', ' inputmode="numeric"') + '</label><label>소요 시간 (분 / 60)' + inp('ldMin', l.mins, '예: 55', ' inputmode="numeric"') + '</label></div>' +
    '<label>풀이 논리</label><div class="bar" style="flex-wrap:wrap;margin:-2px 0 8px">' + LOGIC.map((x, i) => '<label style="display:inline-flex;gap:5px;align-items:center;font-weight:400;margin:0 12px 0 0;white-space:nowrap"><input type="checkbox" style="width:auto;min-height:0;margin:0" id="ldLg' + i + '"' + ((l.logic || []).includes(x) ? ' checked' : '') + '> ' + esc(x) + '</label>').join('') + '</div>' +
    '<label>막힐 때<select id="ldStk">' + STUCK.map(x => opt(x, l.stuck || '', x || '-')).join('') + '</select></label>' +
    '<h3 style="margin:14px 0 6px">② 상담 분석 <span class="sub" style="font-weight:400">(설문·테스트·대화를 보고 원장님 판단 · 보고서에 그대로 나와요)</span></h3>' +
    '<div class="row2"><label>강점' + inp('ldStr', l.strong, '예: 개념 이해 빠름') + '</label><label>보완 우선' + inp('ldWk', l.weak, '예: 일차함수 그래프, 서술형 풀이 과정') + '</label></div>' +
    '<label>종합 소견<textarea id="ldSum" rows="2" placeholder="브리핑에서 어머님께 드릴 한두 문장">' + esc(l.sum || '') + '</textarea></label>' +
    '<div class="row3" style="grid-template-columns:1fr 1fr 1fr"><label>추천 반·요일' + inp('ldRec', l.rec, '예: B반 · 월수금') + '</label><label>배정 교재' + inp('ldBk', l.book, '예: 개념원리 중2-2') + '</label><label>보충 포인트' + inp('ldFix', l.fix, '예: 중1 일차방정식') + '</label></div>' +
    '<label>상담에서 어머님과 나눈 이야기 <span class="sub" style="font-weight:400">(선택 · 적으면 보고서에 나와요)</span><textarea id="ldTalk" rows="2" placeholder="예: 어머님은 개념보다 계산 실수를 걱정하셨고, 겨울방학에 중3-1을 끝내고 싶어 하셨어요.">' + esc(l.talk || '') + '</textarea></label>';
}

export { modalHtml, pMsg, pNotice, pStaff, staffInvite };
