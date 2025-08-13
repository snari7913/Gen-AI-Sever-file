// Gen AI V6 - implements title, composer fixes, circular send, personalized welcome, responsive, fixed nickname, resizable sidebar, delete account
const { useState, useEffect, useMemo, useRef } = React;

const USERS_KEY = 'genai_users';
const CHATS_KEY = (u) => `genai_chats_${u}`;
const SETTINGS_KEY = (u) => `genai_settings_${u}`;
const REMEMBER_ID_KEY = 'genai_remember_id';

const loadUsers = () => { try { return JSON.parse(localStorage.getItem(USERS_KEY)) || [] } catch { return [] } };
const saveUsers = (users) => localStorage.setItem(USERS_KEY, JSON.stringify(users));
const loadChats = (u) => { try { return JSON.parse(localStorage.getItem(CHATS_KEY(u))) || [] } catch { return [] } };
const saveChats = (u, chats) => localStorage.setItem(CHATS_KEY(u), JSON.stringify(chats));
const loadSettings = (u) => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY(u))) || null } catch { return null } };
const saveSettings = (u, s) => localStorage.setItem(SETTINGS_KEY(u), JSON.stringify(s));

function generateChatTitleFrom(message) {
  if (!message) return '';
  const base = message.replace(/\s+/g, ' ').replace(/[\n\r\t]/g, ' ').replace(/[^\p{L}\p{N}\s\-_.?!]/gu, '').trim();
  if (base.length === 0) return '';
  const maxLen = 24;
  return base.length > maxLen ? base.slice(0, maxLen).trim() + '…' : base;
}
function fallbackTitle() {
  const d = new Date(); const pad = (n) => String(n).padStart(2, '0');
  return `새 대화 ${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function App() {
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup' | 'reset' | 'guest'
  const [user, setUser] = useState(null);
  const [username, setUsername] = useState(localStorage.getItem(REMEMBER_ID_KEY) || '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [rememberId, setRememberId] = useState(!!localStorage.getItem(REMEMBER_ID_KEY));
  const [authError, setAuthError] = useState('');
  const [resetAnswer, setResetAnswer] = useState(''); // simple recovery

  const [chatList, setChatList] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  const [showMenu, setShowMenu] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState(null);
  const [forceLogin, setForceLogin] = useState(false); // after guest first send
  const [forceLoginModal, setForceLoginModal] = useState(false); // show overlay modal when forcing
  const [sidebarNarrow, setSidebarNarrow] = useState(false);
  const [sidebarShowMobile, setSidebarShowMobile] = useState(false);

  const textareaRef = useRef(null);
  const messagesEndRef = useRef(null);

  // auto-scroll
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chatList, activeChat]);

  // auto-login last session
  useEffect(() => {
    const last = sessionStorage.getItem('genai_last_user');
    if (last) setUser({ username: last, guest: last === '게스트 모드' });
  }, []);

  // init after login
  useEffect(() => {
    if (!user) return;
    sessionStorage.setItem('genai_last_user', user.username);
    const stored = loadChats(user.username);
    if (stored.length === 0) {
      const welcome = (user.username === '게스트 모드')
        ? 'Gen AI에 오신것을 환영해요!'
        : `${user.username}님! Gen AI에 오신것을 환영해요!`;
      const firstChat = { name: '새 대화', createdAt: Date.now(), messages: [{ role: 'assistant', content: welcome }] };
      setChatList([firstChat]); setActiveChat(0); saveChats(user.username, [firstChat]);
    } else { setChatList(stored); setActiveChat(0); }
    // force nickname = Gen AI (fixed)
    const s = loadSettings(user.username) || { apiKey: '', apiBase: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', temperature: 0.4, nickname: 'Gen AI' };
    setSettings({ ...s, nickname: 'Gen AI' });
  }, [user]);

  const messages = useMemo(() => chatList[activeChat]?.messages || [], [chatList, activeChat]);
  useEffect(() => { if (!user) return; saveChats(user.username, chatList); }, [user, chatList]);

  // grow textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 180) + 'px';
  }, [input]);

  // signup/login/reset
  const handleSignup = () => {
    setAuthError('');
    const users = loadUsers();
    if (!username.trim() || !password.trim() || !confirm.trim() || !resetAnswer.trim()) return setAuthError('모든 필드를 입력해주세요.');
    if (password.length < 4) return setAuthError('비밀번호는 최소 4자 이상이어야 합니다.');
    if (password !== confirm) return setAuthError('비밀번호 확인이 일치하지 않습니다.');
    if (users.find(u => u.username === username.trim())) return setAuthError('이미 존재하는 사용자명입니다.');
    const newUsers = [...users, { username: username.trim(), password, recovery: resetAnswer.trim() }];
    saveUsers(newUsers);
    setUser({ username: username.trim(), guest: false }); setUsername(''); setPassword(''); setConfirm(''); setResetAnswer('');
  };
  const handleLogin = () => {
    setAuthError('');
    const users = loadUsers();
    const found = users.find(u => u.username === username.trim());
    if (!found) return setAuthError('존재하지 않는 사용자명입니다.');
    if (found.password !== password) return setAuthError('비밀번호가 일치하지 않습니다.');
    if (rememberId) localStorage.setItem(REMEMBER_ID_KEY, found.username); else localStorage.removeItem(REMEMBER_ID_KEY);
    setUser({ username: found.username, guest: false }); setUsername(''); setPassword('');
    setForceLoginModal(false); setForceLogin(false);
  };
  const handleReset = () => {
    setAuthError('');
    const users = loadUsers();
    const found = users.find(u => u.username === username.trim());
    if (!found) return setAuthError('존재하지 않는 사용자명입니다.');
    if (!resetAnswer.trim()) return setAuthError('복구 답변을 입력하세요.');
    if ((found.recovery || '') !== resetAnswer.trim()) return setAuthError('복구 답변이 일치하지 않습니다.');
    if (!password.trim() || password.length < 4) return setAuthError('새 비밀번호는 최소 4자.');
    // set new password
    const updated = users.map(u => u.username === found.username ? { ...u, password } : u);
    saveUsers(updated);
    setAuthMode('login');
    setPassword(''); setConfirm(''); setResetAnswer('');
    setAuthError('새 비밀번호가 설정되었습니다. 로그인하세요.');
  };

  const handleLogout = () => {
    setUser(null); setChatList([]); setActiveChat(null); setInput(''); setShowMenu(false); setShowSettings(false); setForceLogin(false); setForceLoginModal(false);
    sessionStorage.removeItem('genai_last_user');
  };

  const startGuest = () => { setUser({ username: '게스트 모드', guest: true }); };

  const handleNewChat = () => {
    const welcome = (user.username === '게스트 모드') ? 'Gen AI에 오신것을 환영해요!' : `${user.username}님! Gen AI에 오신것을 환영해요!`;
    const newChat = { name: '새 대화', createdAt: Date.now(), messages: [{ role: 'assistant', content: welcome }] };
    const updated = [...chatList, newChat]; setChatList(updated); setActiveChat(updated.length - 1);
  };

  async function callModel(payload) {
    if (!settings?.apiKey) throw new Error('API Key가 설정에 없습니다.');
    const base = settings.apiBase || 'https://openrouter.ai/api/v1';
    const res = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${settings.apiKey}`,
        ...(base.includes('openrouter.ai') ? { 'HTTP-Referer': window.location.origin, 'X-Title': 'Gen AI V6' } : {})
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`API ${res.status}: ${text}`);
    }
    const data = await res.json();
    const out = data.choices?.[0]?.message?.content ?? '';
    return out;
  }

  const handleSend = async () => {
    if (!input.trim() || activeChat === null) return;
    if (user?.guest && !forceLogin) {
      // first message allowed, then force login with blur + modal
      setForceLogin(true);
    } else if (user?.guest && forceLogin) {
      setForceLoginModal(true);
      return;
    }

    setError('');
    const current = chatList[activeChat];
    const userMsg = { role: 'user', content: input.trim() };
    const updatedMessages = [...(current.messages || []), userMsg];

    let newName = current.name;
    const hadUser = (current.messages || []).some(m => m.role === 'user');
    if (!hadUser) newName = generateChatTitleFrom(userMsg.content) || fallbackTitle();

    const updatedChat = { ...current, name: newName, messages: updatedMessages };
    const list = [...chatList]; list[activeChat] = updatedChat; setChatList(list); setInput('');

    try {
      let assistantText = '';
      if (settings?.apiKey) {
        const payload = {
          model: settings.model || 'openai/gpt-4o-mini',
          temperature: Number(settings.temperature ?? 0.4),
          messages: [
            { role: 'system', content: 'You are a helpful assistant. Answer step-by-step when it helps clarity.' },
            ...updatedMessages
          ]
        };
        assistantText = await callModel(payload);
      } else {
        assistantText = `(데모) API Key가 설정되어 있지 않아 샘플 응답을 표시합니다. 사용자 메시지: “${userMsg.content}”`;
      }
      const bot = { role: 'assistant', content: assistantText };
      const list2 = [...list];
      const msgs2 = [...updatedMessages, bot];
      list2[activeChat] = { ...updatedChat, messages: msgs2 };
      setChatList(list2);
    } catch (e) {
      setError(e.message);
    }
  };

  const isDev = user?.username === 'snari7913';

  // SETTINGS MODAL (nickname fixed: Gen AI, plus delete account)
  const SettingsModal = () => (
    React.createElement('div', { className: 'modal-backdrop', onClick: () => setShowSettings(false) },
      React.createElement('div', { className: 'modal', onClick: e => e.stopPropagation() },
        React.createElement('h3', null, '설정'),
        React.createElement('div', { className: 'section' },
          React.createElement('div', { className: 'label' }, '표시 이름'),
          React.createElement('input', { className: 'input', value: 'Gen AI', disabled: true })
        ),
        React.createElement('div', { className: 'section', style: { marginTop: 12 } },
          React.createElement('div', { className: 'label' }, 'API Key (OpenRouter 등)'),
          React.createElement('input', {
            className: 'input',
            type: 'password',
            placeholder: 'sk-...',
            value: settings?.apiKey || '',
            onChange: e => setSettings({ ...(settings||{}), apiKey: e.target.value })
          }),
          React.createElement('div', { className: 'muted' }, '브라우저에 저장됩니다. 운영환경에서는 프록시 사용을 권장합니다.')
        ),
        isDev ? React.createElement(React.Fragment, null,
          React.createElement('div', { className: 'hr' }),
          React.createElement('h3', null, '개발자 설정'),
          React.createElement('div', { className: 'section' },
            React.createElement('div', { className: 'label' }, 'API Base URL'),
            React.createElement('input', {
              className: 'input',
              placeholder: 'https://openrouter.ai/api/v1',
              value: settings?.apiBase || 'https://openrouter.ai/api/v1',
              onChange: e => setSettings({ ...(settings||{}), apiBase: e.target.value })
            }),
            React.createElement('div', { className: 'label', style: { marginTop: 8 } }, 'Model ID'),
            React.createElement('input', {
              className: 'input',
              placeholder: 'openai/gpt-4o-mini',
              value: settings?.model || 'openai/gpt-4o-mini',
              onChange: e => setSettings({ ...(settings||{}), model: e.target.value })
            }),
            React.createElement('div', { className: 'label', style: { marginTop: 8 } }, 'Temperature (0~1)'),
            React.createElement('input', {
              className: 'input',
              type: 'number', step: '0.1', min: '0', max: '1',
              value: (settings?.temperature ?? 0.4),
              onChange: e => setSettings({ ...(settings||{}), temperature: Number(e.target.value) })
            })
          )
        ) : null,
        React.createElement('div', { className: 'hr' }),
        React.createElement('div', { className: 'section' },
          React.createElement('div', { className: 'label', style: { color: '#b91c1c' } }, '회원탈퇴'),
          React.createElement('div', { className: 'tip', style: { marginBottom: 8 } }, '회원탈퇴는 복구할 수 없습니다. 모든 대화/설정/계정 정보가 삭제됩니다.'),
          React.createElement('button', {
            className: 'btn danger',
            onClick: () => {
              if (confirm('정말 탈퇴하시겠습니까? 이 작업은 되돌릴 수 없습니다.')) {
                const users = loadUsers().filter(u => u.username !== user.username);
                saveUsers(users);
                localStorage.removeItem(CHATS_KEY(user.username));
                localStorage.removeItem(SETTINGS_KEY(user.username));
                setShowSettings(false);
                setTimeout(() => { alert('계정이 삭제되었습니다.'); }, 10);
                setUser(null);
              }
            }
          }, '회원탈퇴')
        ),
        React.createElement('div', { className: 'hr' }),
        React.createElement('div', { className: 'row', style: { justifyContent: 'space-between' } },
          React.createElement('button', { className: 'btn secondary', onClick: () => setShowSettings(false) }, '닫기'),
          React.createElement('button', { className: 'btn', onClick: () => { saveSettings(user.username, { ...(settings||{}), nickname: 'Gen AI' }); setShowSettings(false); } }, '저장')
        )
      )
    )
  );

  // ------ Auth screens ------
  if (!user) {
    const firstInitial = (username || 'G')[0]?.toUpperCase() || 'G';
    return React.createElement('div', { className: 'authwrap', style: { minHeight:'100%', display:'flex', alignItems:'center', justifyContent:'center' } },
      React.createElement('div', { className: 'card', style: { width: 520, padding: 22 } },
        React.createElement('div', { className: 'row', style: { alignItems:'center', justifyContent:'space-between', gap:12, marginBottom: 8 } },
          React.createElement('div', { className: 'row', style: { alignItems:'center', gap:8 } },
            React.createElement('img', { src: '/logo.svg', alt: 'logo', height: 28 }),
            React.createElement('div', { className: 'brand' }, 'Gen AI V6', React.createElement('span', { className: 'small' }, 'VETA'))
          ),
          React.createElement('div', { className: 'brand' }, firstInitial)
        ),
        React.createElement('div', { style: { height: 8 } }),
        authMode === 'login'
          ? React.createElement(React.Fragment, null,
              React.createElement('div', { style: { fontWeight: 600, marginBottom: 6 } }, '로그인'),
              authError ? React.createElement('div', { className: 'error' }, authError) : null,
              React.createElement('input', { className: 'input', placeholder: 'Username', value: username, onChange: e => setUsername(e.target.value) }),
              React.createElement('input', { className: 'input', placeholder: 'Password', type: 'password', value: password, onChange: e => setPassword(e.target.value) }),
              React.createElement('div', { className: 'row wrap' },
                React.createElement('label', { className: 'tip', style:{ display:'flex', alignItems:'center', gap:6 } },
                  React.createElement('input', { type: 'checkbox', checked: rememberId, onChange: e => { setRememberId(e.target.checked); if (!e.target.checked) localStorage.removeItem(REMEMBER_ID_KEY); } }),
                  '아이디 저장'
                )
              ),
              React.createElement('div', { className: 'row wrap' },
                React.createElement('button', { className: 'btn', onClick: () => { if (rememberId) localStorage.setItem(REMEMBER_ID_KEY, username.trim() || ''); handleLogin(); } }, '로그인'),
                React.createElement('button', { className: 'btn secondary', onClick: () => { setAuthMode('signup'); setAuthError(''); } }, '회원가입'),
                React.createElement('button', { className: 'btn secondary', onClick: () => { setAuthMode('reset'); setAuthError(''); } }, '비밀번호 찾기'),
                React.createElement('button', { className: 'btn secondary', onClick: () => { setAuthMode('guest'); setAuthError(''); } }, '게스트 모드')
              )
            )
          : authMode === 'signup'
            ? React.createElement(React.Fragment, null,
                React.createElement('div', { style: { fontWeight: 600, marginBottom: 6 } }, '회원가입'),
                authError ? React.createElement('div', { className: 'error' }, authError) : null,
                React.createElement('input', { className: 'input', placeholder: 'Username', value: username, onChange: e => setUsername(e.target.value) }),
                React.createElement('input', { className: 'input', placeholder: 'Password (최소 4자)', type: 'password', value: password, onChange: e => setPassword(e.target.value) }),
                React.createElement('input', { className: 'input', placeholder: 'Password 확인', type: 'password', value: confirm, onChange: e => setConfirm(e.target.value) }),
                React.createElement('input', { className: 'input', placeholder: '비밀번호 복구용 질문의 답 (예: 첫 학교 이름)', value: resetAnswer, onChange: e => setResetAnswer(e.target.value) }),
                React.createElement('div', { className: 'row wrap' },
                  React.createElement('button', { className: 'btn', onClick: handleSignup }, '회원가입 후 로그인'),
                  React.createElement('button', { className: 'btn secondary', onClick: () => setAuthMode('login') }, '로그인으로 이동')
                )
              )
            : authMode === 'reset'
              ? React.createElement(React.Fragment, null,
                  React.createElement('div', { style: { fontWeight: 600, marginBottom: 6 } }, '비밀번호 찾기 / 재설정'),
                  authError ? React.createElement('div', { className: 'error' }, authError) : React.createElement('div', { className: 'tip' }, '회원가입 시 저장한 복구 답변을 입력하세요.'),
                  React.createElement('input', { className: 'input', placeholder: 'Username', value: username, onChange: e => setUsername(e.target.value) }),
                  React.createElement('input', { className: 'input', placeholder: '복구 답변', value: resetAnswer, onChange: e => setResetAnswer(e.target.value) }),
                  React.createElement('input', { className: 'input', placeholder: '새 비밀번호 (최소 4자)', type: 'password', value: password, onChange: e => setPassword(e.target.value) }),
                  React.createElement('div', { className: 'row wrap' },
                    React.createElement('button', { className: 'btn', onClick: handleReset }, '재설정'),
                    React.createElement('button', { className: 'btn secondary', onClick: () => setAuthMode('login') }, '로그인으로 이동')
                  )
                )
              : React.createElement(React.Fragment, null,
                  React.createElement('div', { className: 'tip', style: { marginBottom: 8 } }, '게스트 모드로 1회 메시지 전송 후 로그인 창이 표시됩니다.'),
                  React.createElement('div', { className: 'row wrap' },
                    React.createElement('button', { className: 'btn secondary', onClick: () => setAuthMode('login') }, '돌아가기'),
                    React.createElement('button', { className: 'btn', onClick: () => startGuest() }, '게스트 모드 시작')
                  )
                )
      )
    );
  }

  const firstInitial = (user.username === '게스트 모드' ? 'G' : (user.username[0] || 'G')).toUpperCase();
  const nickname = 'Gen AI'; // fixed
  const appBlurClass = (user?.guest && (forceLoginModal || forceLogin)) ? 'app blurred' : 'app';
  const sidebarClass = sidebarNarrow ? 'sidebar narrow' : 'sidebar';
  const sidebarMobileClass = sidebarShowMobile ? ' show' : '';

  return React.createElement(React.Fragment, null,
    React.createElement('div', { className: appBlurClass },
      React.createElement('aside', { className: sidebarClass + sidebarMobileClass, style: { position: 'relative' } },
        React.createElement('div', { className: 'sidebar-header' },
          React.createElement('div', { className: 'left' },
            React.createElement('img', { src: '/logo.svg', alt: 'logo' }),
            React.createElement('span', null, '채팅 기록')
          ),
          React.createElement('button', { className: 'toggle', onClick: () => setSidebarNarrow(v => !v) }, sidebarNarrow ? '▶︎' : '◀︎')
        ),
        React.createElement('div', { className: 'sidebar-body' },
          React.createElement('ul', { className: 'chatlist' },
            (chatList || []).map((c, i) => React.createElement('li', { key: i },
              React.createElement('button', {
                className: i === activeChat ? 'active' : '',
                title: c.name,
                onClick: () => { setActiveChat(i); setSidebarShowMobile(false); }
              }, c.name)
            ))
          )
        ),
        React.createElement('div', { className: 'profile', onClick: () => setShowMenu(v => !v) },
          React.createElement('div', { className: 'avatar' }, firstInitial),
          React.createElement('div', { className: 'meta' },
            React.createElement('div', { className: 'name' }, nickname, React.createElement('span', { className: 'tag' }, 'Veta')),
            React.createElement('div', { className: 'muted' }, user.username)
          )
        ),
        React.createElement('div', null, showMenu ? React.createElement('div', { className: 'popover' },
          React.createElement('button', { onClick: () => { setShowSettings(true); setShowMenu(false); } }, '설정'),
          (user.username === 'snari7913') ? React.createElement('button', { onClick: () => { setShowSettings(true); setShowMenu(false); } }, '개발자 설정') : null,
          React.createElement('button', { onClick: handleLogout }, '로그아웃')
        ) : null)
      ),
      React.createElement('section', { className: 'chat' },
        React.createElement('header', { className: 'appbar' },
          React.createElement('div', { className: 'row', style: { alignItems: 'center', gap: 8 } },
            React.createElement('button', { className: 'menu btn secondary', onClick: () => setSidebarShowMobile(v => !v) }, '메뉴'),
            React.createElement('div', { className: 'brand' }, 'Gen AI V6', React.createElement('span', { className: 'small' }, 'VETA'))
          ),
          React.createElement('div', { className: 'row', style: { alignItems: 'center' } },
            React.createElement('div', { className: 'muted' }, user.username === '게스트 모드' ? '게스트 모드' : user.username)
          )
        ),
        React.createElement('div', { className: 'messages' },
          (chatList[activeChat]?.messages || []).length === 0
            ? React.createElement('div', { className: 'muted', style: { textAlign: 'center', marginTop: 40 } }, 'Gen AI에 오신것을 환영해요! 새로운 대화를 시작해보세요.')
            : (chatList[activeChat]?.messages || []).map((m, idx) => React.createElement('div', { key: idx, style: { display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' } },
                React.createElement('div', { className: `bubble ${m.role === 'user' ? 'from-user' : ''}` }, m.content)
              )),
          React.createElement('div', { ref: messagesEndRef })
        ),
        error ? React.createElement('div', { className: 'error', style: { padding: '0 18px 8px' } }, error) : null,
        React.createElement('div', { className: 'composer-wrap' },
          React.createElement('div', { className: 'composer' },
            React.createElement('textarea', {
              ref: textareaRef,
              className: 'input textarea',
              placeholder: '메시지를 입력하세요',
              value: input,
              onChange: e => setInput(e.target.value),
              onKeyDown: e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }
            }),
            React.createElement('button', { className: 'btn sendbtn', title: '전송', onClick: handleSend }, '↑')
          ),
          React.createElement('div', { className: 'disclaimer' }, 'Gen AI는 실수를 할 수 있습니다.')
        )
      ),
      showSettings ? React.createElement(SettingsModal, null) : null
    ),
    (user?.guest && forceLoginModal) ? React.createElement('div', { className: 'modal-backdrop' },
      React.createElement('div', { className: 'card', style: { width: 560, padding: 22 } },
        React.createElement('div', { style: { fontWeight: 700, marginBottom: 8, textAlign:'center' } }, '로그인 필요'),
        React.createElement('div', { className: 'row wrap' },
          React.createElement('input', { className: 'input', placeholder: 'Username', value: username, onChange: e => setUsername(e.target.value) }),
          React.createElement('input', { className: 'input', placeholder: 'Password', type: 'password', value: password, onChange: e => setPassword(e.target.value) }),
          React.createElement('button', { className: 'btn', onClick: () => { if (rememberId) localStorage.setItem(REMEMBER_ID_KEY, username.trim() || ''); handleLogin(); } }, '로그인'),
          React.createElement('button', { className: 'btn secondary', onClick: () => { setAuthMode('signup'); setForceLoginModal(false); } }, '회원가입'),
          React.createElement('button', { className: 'btn secondary', onClick: () => { setAuthMode('reset'); setForceLoginModal(false); } }, '비밀번호 찾기')
        )
      )
    ) : null
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(React.createElement(App));
