"""새 firestore.rules 를 Firebase Rules API test 로 시험 (게시 안 함). 토큰은 환경변수 TK에서만 읽고 출력하지 않음.
python rulestest.py <rules파일> [--release]"""
import json, os, sys, urllib.request
TK = os.environ['TK']; PRJ = 'themilchak-math'
SRC = open(sys.argv[1], encoding='utf-8').read()
BASE = '/databases/(default)/documents/'
H = {'Authorization': 'Bearer ' + TK, 'Content-Type': 'application/json', 'x-goog-user-project': PRJ}


def call(method, url, body=None):
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers=H, method=method)
    try:
        return json.load(urllib.request.urlopen(r))
    except urllib.error.HTTPError as e:
        raise SystemExit(f'{e.code} {e.read().decode()[:1500]}')


CFG = {'owner': 'T1', 'kiosks': []}
def mocks(extra):
    """extra: {경로: 데이터 또는 None(없음)}"""
    docs = {'config/main': CFG, **extra}
    fm = []
    for p, d in docs.items():
        fm.append({'function': 'exists', 'args': [{'exactValue': BASE + p}], 'result': {'value': d is not None}})
        if d is not None:
            fm.append({'function': 'get', 'args': [{'exactValue': BASE + p}], 'result': {'value': {'data': d}}})
    return fm


def auth(uid, phone, verified):
    tok = {'email': phone + '@themilchak.app'}
    if verified: tok['phone_number'] = '+82' + phone[1:]
    return {'uid': uid, 'token': tok}


MEM_OK = {'phone': '01011112222', 'st': 'ok', 'uid': 'P1', 'sid': 'S1', 'rel': 'mother', 'name': '가나다 어머님'}
MEM_NONE = {'phone': '01011112222', 'st': 'none', 'sid': 'S2', 'rel': 'mother', 'name': '라마바 어머님'}
STF = {'st': 'ok', 'uid': 'D1', 'name': '부원장', 'phone': '01055556666'}
STF_NONE = {'st': 'none', 'name': '새 부원장', 'phone': '01077778888'}
NO = lambda ph: {f'staff/{ph}': None}
cases = [
    # (설명, 사용자, 경로, 문서, 추가 mock, 기대)
    ('번호만 아는 남(인증 X) → 연결된 등록 못 봄', auth('X9', '01011112222', False), 'members/m1', MEM_OK, NO('01011112222'), 'DENY'),
    ('연결된 본인(인증 X 옛 계정) → 봄', auth('P1', '01011112222', False), 'members/m1', MEM_OK, NO('01011112222'), 'ALLOW'),
    ('문자 인증한 번호 주인 → 봄', auth('X9', '01011112222', True), 'members/m1', MEM_OK, NO('01011112222'), 'ALLOW'),
    ('미가입 등록: 인증 X → 못 봄', auth('X9', '01011112222', False), 'members/m2', MEM_NONE, NO('01011112222'), 'DENY'),
    ('미가입 등록: 인증 O → 봄(가입)', auth('X9', '01011112222', True), 'members/m2', MEM_NONE, NO('01011112222'), 'ALLOW'),
    ('원장님 → 봄', auth('T1', '01000000000', True), 'members/m1', MEM_OK, NO('01000000000'), 'ALLOW'),
    ('다른 번호 사람 → 못 봄', auth('P2', '01099990000', True), 'members/m1', MEM_OK, NO('01099990000'), 'DENY'),
    ('부원장 문서: 번호만 아는 남(인증 X) → 못 봄', auth('X9', '01055556666', False), 'staff/01055556666', STF, {'staff/01055556666': STF}, 'DENY'),
    ('부원장 본인(인증 X) → 봄', auth('D1', '01055556666', False), 'staff/01055556666', STF, {'staff/01055556666': STF}, 'ALLOW'),
    ('등록만 된 부원장(인증 O) → 봄(가입)', auth('D2', '01077778888', True), 'staff/01077778888', STF_NONE, {'staff/01077778888': STF_NONE}, 'ALLOW'),
    ('등록만 된 부원장(인증 X) → 못 봄', auth('D2', '01077778888', False), 'staff/01077778888', STF_NONE, {'staff/01077778888': STF_NONE}, 'DENY'),
    ('없는 부원장 문서(인증 O, 학부모) → 봄(없음 확인)', auth('P1', '01011112222', True), 'staff/01011112222', None, NO('01011112222'), 'ALLOW'),
    # 기존 동작 그대로인지
    ('학부모 → 연결된 아이 학생 문서 봄', auth('P1', '01011112222', True), 'students/S1', {'name': '가나다'}, {**NO('01011112222'), 'users/P1': {'sids': ['S1'], 'rels': {'S1': 'mother'}, 'ths': []}}, 'ALLOW'),
    ('학부모 → 남의 아이 학생 문서 못 봄', auth('P1', '01011112222', True), 'students/S2', {'name': '라마바'}, {**NO('01011112222'), 'users/P1': {'sids': ['S1'], 'rels': {'S1': 'mother'}, 'ths': []}}, 'DENY'),
    ('학부모 → 정산 못 봄', auth('P1', '01011112222', True), 'fin/2026-12', {'x': 1}, {**NO('01011112222'), 'users/P1': {'sids': ['S1'], 'rels': {'S1': 'mother'}, 'ths': []}}, 'DENY'),
    ('부원장 → 학생명부 상세(sinfo) 못 봄', auth('D1', '01055556666', True), 'sinfo/S1', {'birth': 'x'}, {'staff/01055556666': STF}, 'DENY'),
]
tcs = []
for name, a, path, data, extra, exp in cases:
    req = {'auth': a, 'method': 'get', 'path': BASE + path}
    tc = {'request': req, 'expectation': exp, 'functionMocks': mocks(extra)}
    if data is not None: tc['resource'] = {'data': data}
    tcs.append(tc)
res = call('POST', f'https://firebaserules.googleapis.com/v1/projects/{PRJ}:test',
           {'source': {'files': [{'name': 'firestore.rules', 'content': SRC}]}, 'testSuite': {'testCases': tcs}})
if res.get('issues'): print('규칙 문법 문제:', json.dumps(res['issues'], ensure_ascii=False)[:1500])
bad = 0
for (name, *_), r in zip(cases, res.get('testResults', [])):
    ok = r.get('state') == 'SUCCESS'; bad += not ok
    print(('통과 ' if ok else '실패 ') + name + ('' if ok else '  ' + json.dumps(r.get('debugMessages', r), ensure_ascii=False)[:400]))
print(f'{len(cases) - bad}/{len(cases)} 통과')
if bad or any(i.get('severity') == 'ERROR' for i in res.get('issues', [])): sys.exit(1)

if '--release' in sys.argv:
    rs = call('POST', f'https://firebaserules.googleapis.com/v1/projects/{PRJ}/rulesets', {'source': {'files': [{'name': 'firestore.rules', 'content': SRC}]}})
    rel = call('PATCH', f'https://firebaserules.googleapis.com/v1/projects/{PRJ}/releases/cloud.firestore',
               {'release': {'name': f'projects/{PRJ}/releases/cloud.firestore', 'rulesetName': rs['name']}})
    print('게시:', rel['rulesetName'], rel['updateTime'])
