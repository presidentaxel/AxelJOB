import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

test('connexion et inscription montrent les aides avant envoi', async () => {
  const auth = await readFile(path.join(ROOT, 'src/components/AuthForm.jsx'), 'utf8');
  assert.match(auth, /className="auth-required"/);
  assert.match(auth, /placeholder="toi@email.fr"/);
  assert.match(auth, /\$\{PASSWORD_MIN_LENGTH\} caractères minimum/);
  assert.match(auth, /placeholder="Le même mot de passe"/);
  assert.match(auth, /id="auth-password-rule"[\s\S]*aria-live="polite"[\s\S]*passwordRuleMessage \|\| PASSWORD_RULE_HINT/);
  assert.match(auth, /passwordMismatch && \([\s\S]*Doit être identique au mot de passe\./);
  assert.match(auth, /submitAttempted/);
  assert.match(auth, /if \(!EMAIL_RE\.test\(email\.trim\(\)\)\) return;/);
  assert.match(auth, /Adresse e-mail invalide\./);
  assert.match(auth, /invalid=\{Boolean\(passwordRuleMessage\)\}/);
  assert.match(auth, /invalid=\{passwordMismatch\}/);
});
