/**
 * Règle de mot de passe (AXE-1542, recommandation CNIL 2022-100) :
 * 12 caractères minimum avec majuscule, minuscule, chiffre et caractère spécial.
 * S'applique à la création et au changement de mot de passe, jamais à la connexion
 * (les comptes existants gardent leur ancien mot de passe).
 * Les classes de caractères sont celles de Supabase Auth (« lowercase, uppercase,
 * digits and symbols »), pour que le front et l'API acceptent les mêmes mots de passe.
 */
export const PASSWORD_MIN_LENGTH = 12;

export const PASSWORD_RULE_HINT =
  '12 caractères minimum, avec une majuscule, une minuscule, un chiffre et un caractère spécial.';

const CHECKS = [
  [(p) => /[A-Z]/.test(p), 'une majuscule'],
  [(p) => /[a-z]/.test(p), 'une minuscule'],
  [(p) => /[0-9]/.test(p), 'un chiffre'],
  [(p) => /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/.test(p), 'un caractère spécial (ex. ! ? # @)'],
];

/** Message qui dit ce qui manque, ou '' si le mot de passe respecte la règle. */
export function passwordRuleError(password) {
  const value = password || '';
  const missing = [];
  if (value.length < PASSWORD_MIN_LENGTH) {
    const left = PASSWORD_MIN_LENGTH - value.length;
    missing.push(`${left} caractère${left > 1 ? 's' : ''} de plus`);
  }
  for (const [ok, label] of CHECKS) if (!ok(value)) missing.push(label);
  return missing.length ? `Il manque : ${missing.join(', ')}.` : '';
}
