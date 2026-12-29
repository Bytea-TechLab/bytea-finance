// Tela de Login / Cadastro + botao "Ver demonstracao".
import { APP_NAME } from '../../config.js';
import { login, register } from '../../auth.js';
import { enterDemoMode } from '../../demo.js';
import { navigate } from '../../router.js';
import { clear, el } from '../../util/dom.js';
import { openModal } from '../modal.js';

export function renderLoginScreen(container, { onAuthenticated }) {
  clear(container);

  let tab = 'login'; // 'login' | 'register'
  let busy = false;

  const errorBox = el('div', { className: 'error-box hidden', role: 'alert' });
  const nameInput = el('input', {
    className: 'input',
    type: 'text',
    id: 'auth-name',
    autocomplete: 'name',
    maxlength: '80',
    placeholder: 'Seu nome',
  });
  const nameField = el('div', { className: 'field hidden' }, [
    el('label', { for: 'auth-name', text: 'Nome' }),
    nameInput,
  ]);

  const emailInput = el('input', {
    className: 'input',
    type: 'email',
    id: 'auth-email',
    autocomplete: 'email',
    required: true,
    placeholder: 'voce@exemplo.com',
  });
  const passwordInput = el('input', {
    className: 'input',
    type: 'password',
    id: 'auth-password',
    autocomplete: 'current-password',
    required: true,
    minlength: '8',
    placeholder: 'Mínimo 8 caracteres',
  });

  const submitBtn = el('button', {
    type: 'submit',
    className: 'btn btn-primary btn-block',
    text: 'Entrar',
  });

  const btnTabLogin = el('button', { type: 'button', className: 'active', text: 'Entrar' });
  const btnTabReg = el('button', { type: 'button', text: 'Criar conta' });

  function setError(msg) {
    if (!msg) {
      errorBox.classList.add('hidden');
      errorBox.textContent = '';
    } else {
      errorBox.textContent = msg;
      errorBox.classList.remove('hidden');
    }
  }

  function switchTab(next) {
    tab = next;
    setError('');
    btnTabLogin.classList.toggle('active', tab === 'login');
    btnTabReg.classList.toggle('active', tab === 'register');
    nameField.classList.toggle('hidden', tab === 'login');
    passwordInput.setAttribute('autocomplete', tab === 'login' ? 'current-password' : 'new-password');
    submitBtn.textContent = tab === 'login' ? 'Entrar' : 'Criar conta';
  }

  btnTabLogin.addEventListener('click', () => switchTab('login'));
  btnTabReg.addEventListener('click', () => switchTab('register'));

  const form = el(
    'form',
    {
      className: 'stack',
      onSubmit: async (e) => {
        e.preventDefault();
        if (busy) return;
        setError('');

        if (!navigator.onLine) {
          setError('Sem conexão com a internet. O primeiro login exige internet; ou use "Ver demonstração" offline.');
          return;
        }

        const email = emailInput.value.trim();
        const password = passwordInput.value;
        const name = nameInput.value.trim();

        if (tab === 'register' && !name) {
          setError('Informe seu nome.');
          return;
        }

        busy = true;
        submitBtn.disabled = true;
        submitBtn.textContent = tab === 'login' ? 'Entrando…' : 'Criando conta…';

        try {
          if (tab === 'login') {
            await login({ email, password });
          } else {
            await register({ name, email, password });
          }
          if (typeof onAuthenticated === 'function') {
            await onAuthenticated();
          }
          navigate('/dashboard');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Não foi possível concluir.');
        } finally {
          busy = false;
          submitBtn.disabled = false;
          submitBtn.textContent = tab === 'login' ? 'Entrar' : 'Criar conta';
        }
      },
    },
    [
      el('div', { className: 'segmented' }, [btnTabLogin, btnTabReg]),
      errorBox,
      nameField,
      el('div', { className: 'field' }, [
        el('label', { for: 'auth-email', text: 'E-mail' }),
        emailInput,
      ]),
      el('div', { className: 'field' }, [
        el('label', { for: 'auth-password', text: 'Senha' }),
        passwordInput,
      ]),
      submitBtn,
    ]
  );

  const demoBtn = el('button', {
    type: 'button',
    className: 'btn btn-block',
    id: 'btn-enter-demo',
    text: 'Ver demonstração (offline, dados fictícios)',
    onClick: async () => {
      demoBtn.disabled = true;
      try {
        await enterDemoMode();
        navigate('/dashboard');
      } finally {
        demoBtn.disabled = false;
      }
    },
  });

  const openLegal = (title) => {
    openModal({
      title,
      contentNode: el('p', {
        className: 'muted',
        text: '[TEXTO PENDENTE — REVISÃO DO MATEUS]',
      }),
    });
  };

  const wrap = el('div', { className: 'auth-wrap stack' }, [
    el('div', { className: 'auth-brand' }, [
      el('img', {
        src: './assets/icons/icon-192.png',
        alt: APP_NAME,
        className: 'auth-logo-img',
        width: '68',
        height: '68',
      }),
      el('h1', { className: 'brand-wordmark' }, [
        el('strong', { text: 'BYTEA' }),
        ' ',
        el('span', { className: 'brand-accent', text: 'FINANCE' }),
      ]),
      el('p', { className: 'muted', text: 'Controle financeiro pessoal offline-first' }),
    ]),
    el('div', { className: 'card stack' }, [form]),
    el('div', { className: 'card stack' }, [
      el('p', {
        className: 'muted text-sm',
        text: 'Quer conhecer o app sem criar conta? O modo demonstração roda 100% no seu aparelho com dados fictícios.',
      }),
      demoBtn,
    ]),
    el('div', { className: 'row row-center text-sm' }, [
      el('button', {
        type: 'button',
        className: 'btn btn-ghost btn-sm',
        text: 'Privacidade',
        onClick: () => openLegal('Política de Privacidade'),
      }),
      el('button', {
        type: 'button',
        className: 'btn btn-ghost btn-sm',
        text: 'Termos de Uso',
        onClick: () => openLegal('Termos de Uso'),
      }),
    ]),
  ]);

  container.appendChild(wrap);
}
