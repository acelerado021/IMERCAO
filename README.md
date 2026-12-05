# Livro Imersão

Plataforma do projeto **Livro Imersão** (Ministério MAR · PIBJC): cadastro de escritores, envio de devocionais e painel do organizador para montar o livro.

- `index.html`, `app.js` — site (estático, publicado na Vercel)
- `config.js` — endereço e chave pública do Supabase, prazo final
- `supabase.sql` — tabelas e regras de segurança do banco

## Acesso ao painel
1. Supabase → Authentication → Users → **Add user** (e-mail e senha do organizador, marque "Auto Confirm User").
2. Supabase → SQL Editor, rode:
   `insert into public.admins (user_id) select id from auth.users where email = 'EMAIL-DO-ORGANIZADOR';`
3. Entre em `/#painel` no site com esse e-mail e senha.
