/**
 * The README is the package's storefront on npm, GitHub, Glama and Smithery.
 * Its numbers come from the code: tool count, names and prices from
 * MCP_TOOLS, prompt arguments from MCP_PROMPTS, the code count from the
 * code_suggest description, and every environment variable the source reads
 * must be documented. Claims the product cannot make are refused outright.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { MCP_PROMPTS } from '../src/prompts.js';
import { MCP_TOOLS, getToolByName } from '../src/tools.js';

const README = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const SRC_DIR = new URL('../src/', import.meta.url);

const section = (heading) => {
  const start = README.indexOf(`\n${heading}`);
  assert.notEqual(start, -1, `README has no "${heading}" section`);
  const next = README.indexOf('\n## ', start + heading.length + 1);
  return README.slice(start, next === -1 ? undefined : next);
};
const tableRows = (text) => text.split('\n').filter((line) => /^\| `[^`]+` \|/.test(line));
const cells = (row) => row.split('|').slice(1, -1).map((cell) => cell.trim());

const isPerCode = (tool) => Boolean(tool.schema.codes);
const priceLabel = (tool) => (tool.price === 'free' ? 'free' : `${tool.price}${isPerCode(tool) ? '/code' : ''}`);
const credits = (tool) => Math.round(Number(tool.price.replace('$', '')) * 1000);

describe('README: the tool catalog comes from MCP_TOOLS', () => {
  const toolsSection = section(`## Tools (${MCP_TOOLS.length})`);
  const rows = tableRows(toolsSection);

  it('should state the tool count in the heading and the introduction', () => {
    assert.match(README, new RegExp(`\\*\\*${MCP_TOOLS.length} tools\\*\\*`));
  });

  it('should list every tool once, and nothing else', () => {
    const listed = rows.map((row) => cells(row)[0].replace(/`/g, ''));
    assert.deepEqual([...listed].sort(), MCP_TOOLS.map((t) => t.name).sort());
  });

  for (const tool of MCP_TOOLS) {
    it(`should price ${tool.name} at ${priceLabel(tool)}`, () => {
      const row = rows.find((r) => cells(r)[0] === `\`${tool.name}\``);
      assert.equal(cells(row).at(-1), priceLabel(tool));
    });
  }

  it('should give the per-call credit range computed from the prices', () => {
    const perCall = MCP_TOOLS.filter((t) => t.price !== 'free' && !isPerCode(t));
    const low = Math.min(...perCall.map(credits));
    const high = Math.max(...perCall.map(credits));
    const cheapest = perCall.find((t) => credits(t) === low).name;
    const dearest = perCall.find((t) => credits(t) === high).name;
    assert.ok(README.includes(`from ${low} credit${low === 1 ? '' : 's'} (\`${cheapest}\`) to ${high} credits (\`${dearest}\`) per call`));
  });

  it('should not say every paid tool is priced per call: the batch tools are priced per code', () => {
    const intro = section('## Free tools (no API key)');
    assert.doesNotMatch(intro, /\d+ are paid per call/);
    for (const tool of MCP_TOOLS.filter(isPerCode)) assert.ok(intro.includes(`\`${tool.name}\``), tool.name);
  });

  it('should name the six free no-key tools in the free-tools table', () => {
    const free = tableRows(section('## Free tools (no API key)')).map((row) => cells(row)[0].replace(/`/g, ''));
    assert.deepEqual(free.sort(), MCP_TOOLS.filter((t) => t.price === 'free' && t.auth === false).map((t) => t.name).sort());
  });

  it('should quote the code count the tools themselves state', () => {
    const [, stated] = getToolByName('code_suggest').description.match(/(\d+)K-code/);
    const claims = [...README.matchAll(/(\d+)K\+/g)].map((m) => m[1]);
    assert.ok(claims.length > 0);
    claims.forEach((claim) => assert.equal(claim, stated));
  });
});

describe('README: prompts come from MCP_PROMPTS', () => {
  const rows = tableRows(section('## Prompts'));

  for (const prompt of MCP_PROMPTS) {
    it(`should list ${prompt.name} with its arguments`, () => {
      const row = rows.find((r) => cells(r)[0] === `\`${prompt.name}\``);
      assert.ok(row, prompt.name);
      for (const [name, schema] of Object.entries(prompt.argsSchema)) {
        assert.ok(cells(row)[1].includes(`\`${name}${schema.isOptional() ? '?' : ''}\``), `${prompt.name}: ${name}`);
      }
    });
  }
});

describe('README: every environment variable the source reads is documented', () => {
  const source = readdirSync(SRC_DIR).filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL(f, SRC_DIR), 'utf8')).join('\n');
  const names = [...new Set([...source.matchAll(/\benv\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]))];
  const documented = tableRows(section('## Environment variables')).map((row) => cells(row)[0].replace(/`/g, ''));

  it('should find the variables in the source', () => {
    assert.ok(names.includes('MCP_API_KEY') && names.includes('MCP_HTTP_TOKEN'), names.join(', '));
  });

  for (const name of names) {
    it(`should document ${name}`, () => {
      assert.ok(documented.includes(name), name);
    });
  }
});

describe('README: claims the product does not make', () => {
  for (const [label, pattern] of [
    ['a HIPAA compliance claim', /HIPAA[- ]?(compliant|compliance|ready|audit)/i],
    ['"no authentication" (the hosted connector is OAuth-protected)', /no authentication/i],
    ['"tools work immediately" (the connector needs a sign-in)', /tools work immediately/i],
    ['a crypto / USDC / x402 payment rail', /USDC|x402|crypto/i],
    ['"everything is read-only" (buy_credits opens a checkout)', /everything is read-only|all (the )?tools are read-only/i],
    ['CPT as public domain (it is AMA copyright)', /CPT[^.\n]*public domain|public domain[^.\n]*CPT/i],
    ['a public-domain claim about any data source (RxNorm, for one, comes under NLM terms)', /public domain/i],
    ['drug names or spans from ner_extract (it extracts codes, dates and a dose unit)', /`ner_extract`[^\n]*((?<!no )drug names|medication names|span)/i],
    ['an identifier scan or a score from compliance_audit (it audits one DMEPOS order)', /`compliance_audit`[^\n]*(SSN|MRN|date-of-birth|score)/i],
    ['a signal strength from drug_interactions', /`drug_interactions`[^\n]*signal/i],
    ['the retired Claude setup path (Settings → Connectors)', /Settings → Connectors/],
    ['"no account needed" for the OAuth connector', /no account needed/i],
    ['the JSON price list as a Stripe or top-up page', /(Stripe|top[- ]?up)[\s\S]{0,80}credits\/pricing|credits\/pricing[\s\S]{0,80}(Stripe|top[- ]?up)/i],
    ['a browsable link to the POST-only register endpoint', /\]\(https:\/\/mymedi-ai\.com\/bot-marketplace\/register\)/],
    ['a stale code count', /81K|81,769/],
    ['a dated data release', /\b(Jan(uary)?|Feb(ruary)?|Mar(ch)?|Apr(il)?|May|June?|July?|Aug(ust)?|Sep(tember)?|Oct(ober)?|Nov(ember)?|Dec(ember)?) 20\d\d\b/],
    ['credit headers an MCP client never sees', /## Credit Balance Headers/],
    ['interaction checks in drug_rxnorm', /drug_rxnorm[^\n]*interaction/i],
  ]) {
    it(`should not contain ${label}`, () => {
      assert.doesNotMatch(README, pattern);
    });
  }

  // Any mention of HIPAA or a BAA must be a disclaimer ("no HIPAA ...",
  // "signs no BAA"): the product is PHI-free and signs no BAA, so "HIPAA-safe",
  // "HIPAA-friendly" or "BAA available" are claims it cannot make.
  const withoutDisclaimers = (text, term) =>
    text.replace(new RegExp(`\\b(?:not|no|never|without|makes no|signs no)\\b[^.\\n]{0,60}\\b${term}\\b[^.\\n]*`, 'gi'), '');

  it('should mention HIPAA only to disclaim it', () => {
    assert.doesNotMatch(withoutDisclaimers(README, 'HIPAA'), /HIPAA/i);
  });

  it('should mention a BAA only to disclaim it', () => {
    assert.doesNotMatch(withoutDisclaimers(README, 'BAA'), /\bBAA\b/);
  });

  // Public copy speaks about the product, never as a person: no first-person
  // voice outside code, where "my-agent" is an example value.
  it('should use no first-person voice outside code', () => {
    const prose = README.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
    assert.doesNotMatch(prose, /\b(?:we|We|our|Our|us|Us|my|My)\b|\bI\b/);
  });

  // No personal name, handle or private address. The names are compared as
  // SHA-256 digests so this public test does not spell what it guards against.
  it('should name no person', () => {
    const PERSONAL = new Set([
      '4c0456c69d255b29719c03eb3b0f64b2d291f2107c4d53b0536ed204ae2c1251',
      '2be4e33aa3e21f6ff7ad144f8fd58228a1cce3b50340b4805ff0c63480eec488',
      'af46328899f1fe59299389add8340d77712f5bac2e1d5c75023d758113f012fa',
      'ad5dca559474ea0deef128c87b1172d847ea94ab3b5fbfee75dc61a780ee3245',
    ]);
    const words = README.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    const named = words.filter((word) => PERSONAL.has(createHash('sha256').update(word).digest('hex')));
    assert.deepEqual(named, []);
    const emails = README.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [];
    emails.forEach((email) => assert.match(email, /@mymedi-ai\.com$/, email));
    assert.doesNotMatch(README, /\b(?:author|maintainer|written by|created by)\b\s*:/i);
    assert.doesNotMatch(README, /linkedin\.com\/in\/|(?:twitter|x)\.com\/\w/i);
  });

  it('should give info@mymedi-ai.com as the only contact address', () => {
    const emails = README.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [];
    assert.ok(emails.length > 0);
    emails.forEach((email) => assert.equal(email, 'info@mymedi-ai.com'));
  });

  it('should describe the _billing field paid results carry', () => {
    assert.match(README, /`_billing`/);
  });

  it('should document the --http mode and its token', () => {
    assert.match(README, /--http/);
    assert.match(README, /MCP_HTTP_TOKEN/);
  });

  // With MCP_HOST=0.0.0.0 the server has no name of its own: a client that
  // reaches it by LAN or Docker-host IP sends that IP as Host, and gets 403
  // unless it is listed.
  it('should say which addresses go in MCP_ALLOWED_HOSTS when listening on 0.0.0.0', () => {
    assert.match(README, /MCP_HOST=0\.0\.0\.0[^\n]*LAN[^\n]*Docker[^\n]*MCP_ALLOWED_HOSTS/);
  });

  it('should note that CPT is AMA copyright', () => {
    assert.match(README, /CPT® is a registered trademark of the American Medical Association/);
  });
});

describe('README: the clinical tools and the Claude setup path', () => {
  const row = (tool) => README.split('\n').find((line) => line.startsWith(`| \`${tool}\``)) ?? '';

  it('should describe ner_extract as whole ICD-10-CM, HCPCS and keyword-marked CPT codes checked against the code sets', () => {
    assert.match(row('ner_extract'), /ICD-10-CM, HCPCS Level II \(with modifiers\) and keyword-marked CPT codes[^|]*checked against the code sets/);
  });

  it('should describe compliance_audit as a DMEPOS order documentation audit that can fail', () => {
    assert.match(row('compliance_audit'), /one DMEPOS order's documentation[^|]*fails when any requirement fails/);
  });

  it('should give the current Claude connector paths for individual and organization plans', () => {
    assert.match(README, /Customize → Connectors → \*\*\+ Add\*\* → \*\*Add custom connector\*\*/);
    assert.match(README, /Organization settings → Connectors → \*\*Add\*\* → \*\*Custom\*\* → \*\*Web\*\*/);
  });

  it('should note the clinical and code tool changes for 1.7.8', () => {
    const notes = section('## Changes in 1.7.8');
    [
      'compliance_audit', 'drug_interactions', 'ner_extract',
      'code_suggest', 'code_crossref', 'code_validate', 'code_validate_batch', 'claims_validate',
    ].forEach((tool) => assert.match(notes, new RegExp(`\`${tool}\``)));
  });

  it('should take auditType as an optional dme_order, as the 1.7.8 notes say', () => {
    const { auditType } = getToolByName('compliance_audit').schema;
    assert.deepEqual(
      [undefined, 'dme_order', 'general', 'hipaa'].map((value) => auditType.safeParse(value).success),
      [true, true, false, false],
    );
    assert.match(section('## Changes in 1.7.8'), /`auditType` is optional and takes only `dme_order`/);
  });

  it('should note the drug_enrich and pa_predict changes for 1.7.9', () => {
    const notes = section('## Changes in 1.7.9');
    assert.match(notes, /`drug_enrich` summary[^\n]*no treatment advice/);
    assert.match(notes, /`pa_predict` recommendation states the CMS requirement/);
  });

  it('should note annotations.title and the NUCC specialty descriptions for 1.7.10', () => {
    const notes = section('## Changes in 1.7.10');
    assert.match(notes, /`annotations\.title`/);
    ['provider_search', 'market_analysis'].forEach((tool) => assert.match(notes, new RegExp(`\`${tool}\``)));
    assert.match(notes, /NPPES \(NUCC\) taxonomy description/);
  });

  it('should say in the 3.0.0 notes which SDK the package moved to and which revisions it serves', () => {
    const notes = section('## Changes in 3.0.0');
    ['@modelcontextprotocol/server', '@modelcontextprotocol/sdk', 'createMcpServer()', 'server/discover', 'initialize', 'additionalProperties: false']
      .forEach((name) => assert.ok(notes.includes(`\`${name}\``), name));
    assert.match(notes, /2026-07-28/);
  });

  it('should say in the HTTP mode section that a 2026-07-28 request opens no session', () => {
    assert.match(section('## HTTP mode (`--http`)'), /2026-07-28[^\n]*no session/);
  });

  it('should say in the 2.2.0 notes how an exempt supplier is reported', () => {
    const notes = section('## Changes in 2.2.0');
    ['compliance_audit', 'priorAuthorization', 'paExemption'].forEach((name) => assert.match(notes, new RegExp(`\`${name}\``)));
    assert.match(notes, /"exempt"/);
  });

  it('should say in the 2.1.0 notes which blocks and argument the tools gained', () => {
    const notes = section('## Changes in 2.1.0');
    ['competitiveBidding', 'replacementItem', 'policyModifiers', 'order_readiness_checklist', 'reimbursement_basic', 'compliance_audit', 'modifier_advisor']
      .forEach((name) => assert.match(notes, new RegExp(`\`${name}\``)));
  });

  it('should say in the 2.0.0 notes which nine tools were retired', () => {
    const notes = section('## Changes in 2.0.0');
    [
      'drug_lookup', 'drug_interactions', 'drug_rxnorm', 'drug_enrich', 'trials_search',
      'disease_surveillance', 'market_analysis', 'provider_payments', 'provider_enrich',
    ].forEach((tool) => assert.match(notes, new RegExp(`\`${tool}\``)));
  });

  it('should list no retired tool in the tool tables', () => {
    const tables = README.slice(README.indexOf('## Tools ('), README.indexOf('## Prompts'));
    assert.doesNotMatch(tables, /drug_|trials_search|disease_surveillance|market_analysis|provider_payments|provider_enrich/);
  });
});
