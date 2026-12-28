// Finds names of AI models that have an announced end date. Used by the web page, the command and the GitHub Action.

const CODE = /\.(py|ipynb|js|mjs|cjs|jsx|ts|tsx|mts|cts|vue|svelte|astro|php|rb|go|rs|java|kt|kts|scala|cs|vb|fs|swift|m|dart|lua|ex|exs|erl|r|jl|pl|sh|bash|zsh|fish|ps1|bat|json|jsonc|json5|ya?ml|toml|ini|cfg|conf|properties|env|tf|xml|html?|ejs|hbs|liquid|sql|graphql|md|mdx|rst|txt|gs|bas|nix)$/i;
const NAMED = /(^|\/)(\.env[^/]*|Dockerfile[^/]*|Makefile|Procfile|Jenkinsfile)$/;
const SKIP = /(^|\/)(node_modules|bower_components|vendor|third_party|dist|build|out|target|\.git|\.next|\.nuxt|\.venv|venv|site-packages|__pycache__|coverage|CHANGELOG[^/]*)(\/|$)|(^|\/)(package-lock\.json|npm-shrinkwrap\.json|composer\.lock|[^/]*\.min\.(js|css)|[^/]*\.map)$/i;
const ASIDE = /(^|\/)(tests?|__tests__|specs?|fixtures?|docs?|examples?|benchmarks?|cassettes)(\/|$)|\.(md|mdx|rst|txt)$|[._-](test|spec)\.[a-z]+$/i;

export const MAX_BYTES = 1_000_000;
export const wanted = (path, size = 0) => size <= MAX_BYTES && !SKIP.test(path) && (CODE.test(path) || NAMED.test(path));
/** Tests, examples and documents: worth changing, but they don't stop an app from working. */
export const aside = (path) => ASIDE.test(path);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function matcher(models) {
  const byId = new Map(models.map((m) => [m.id, m])), ids = [...byId.keys()].sort((a, b) => b.length - a.length);
  // Short names such as o1 are common letters, so they count only inside quotes. The others must stand alone: gpt-4o isn't found in gpt-4o-mini.
  const long = ids.filter((i) => i.length > 3).map(escape).join('|'), short = ids.filter((i) => i.length <= 3).map(escape).join('|');
  const rule = new RegExp(`(?<![\\w-])(${long})(?![\\w-]|\\.\\d|/)${short ? `|(?<=["'\`])(${short})(?=["'\`])` : ''}`, 'g');
  /** Every line that names one of the models: [{line, text, model}]. */
  return (text) => {
    const found = [];
    text.split('\n').forEach((line, i) => {
      if (line.length > 20000) return;
      const seen = new Set();
      for (const hit of line.matchAll(rule)) {
        const id = hit[1] ?? hit[2];
        if (seen.has(id)) continue;
        seen.add(id); found.push({ line: i + 1, text: line.trim().slice(0, 200), model: byId.get(id) });
      }
    });
    return found;
  };
}

const GUIDES = 'https://flintglade.com/ai-shutdowns/';
/** What has to change besides the name, where the maker's own pages say so. */
export function advice(model) {
  if (/^(tts-1|gpt-4o-mini-tts)/.test(model.id)) return { text: 'The listed replacement does not work at /v1/audio/speech, so changing the name alone fails.', url: GUIDES + 'openai-tts-1/' };
  if (/^(whisper-1|gpt-4o(-mini)?-transcribe)/.test(model.id) && model.instead.includes('gpt-transcribe')) return { text: 'gpt-transcribe works at the same address, but OpenAI lists subtitles, word times and speaker labels only for the models that end.', url: GUIDES + 'whisper-1/' };
  if (model.instead.includes('gpt-6-luna')) return { text: 'Also set reasoning_effort to "none". The new model thinks by default, and then refuses temperature, top_p and tools in Chat Completions.', url: GUIDES + 'gpt-4o/' };
  return null;
}

/** Groups findings by model: the next to end first, then those already off, latest first. */
export function group(findings, today = new Date().toISOString().slice(0, 10)) {
  const groups = new Map();
  for (const f of findings) (groups.get(f.model.id) ?? groups.set(f.model.id, { model: f.model, places: [] }).get(f.model.id)).places.push(f);
  return [...groups.values()].map((g) => ({ ...g, days: Math.round((Date.parse(g.model.date) - Date.parse(today)) / 864e5) }))
    .sort((a, b) => (a.days < 0) - (b.days < 0) || (a.days < 0 ? b.days - a.days : a.days - b.days) || b.places.length - a.places.length);
}
export const when = (days) => (days < 0 ? 'already switched off' : days === 0 ? 'ends today' : days === 1 ? 'ends tomorrow' : `ends in ${days} days`);
