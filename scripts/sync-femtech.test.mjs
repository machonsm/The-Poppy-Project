import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, parseCsv } from './sync-femtech.mjs';

const row = overrides => ({ 'Column 1': 'Example', Group: 'FemTech in PL', Category: 'Diagnostyka: Narzędzia do wykrywania, monitorowania i diagnozowania', 'Sub-Category': 'Menopauza', Location: '', Website: 'example.org', Founders: 'private', Funding: 'private', ...overrides });
test('Polish-only import, default Warsaw and public-field allowlist', () => {
  const result = convert([row({}), row({ Group: 'PL FemTech Founder abroad' }), row({ Group: 'Foreign Founder in PL' })]);
  assert.equal(result.companies.length, 1);
  assert.equal(result.companies[0].cityId, 'warszawa');
  assert.equal(result.companies[0].assumedLocation, true);
  assert.equal(result.companies[0].website, 'https://example.org/');
  assert.equal(result.sectors[0].label.en, 'Menopause');
  assert(!JSON.stringify(result).includes('private'));
});
test('CSV handles quotes, commas and multiline values', () => {
  const rows = parseCsv('\uFEFFColumn 1,Group,Category,Sub-Category,Location,Website\r\n"Firm, \"\"A\"\"",FemTech in PL,Tech,Health,"Warsaw,\nMannheim",example.org\r\n');
  assert.equal(rows[0]['Column 1'], 'Firm, "A"');
  assert.equal(rows[0].Location, 'Warsaw,\nMannheim');
});
test('Real supplied locations take precedence; unknown towns stay listed', () => {
  assert.equal(convert([row({Location:'Wtelno'})]).companies[0].cityId, 'wtelno');
  const company = convert([row({Location:'New town',Website:''})]).companies[0];
  assert.equal(company.cityId, null);
  assert.equal(company.location.pl, 'New town');
  assert.equal(company.assumedLocation, false);
  assert.equal(company.website, null);
});
test('Reject empty, invalid and duplicate imports before writing snapshot', () => {
  assert.throws(() => parseCsv('<html>Login</html>'));
  assert.throws(() => convert([]));
  assert.throws(() => convert([row({Website:'javascript:alert(1)'})]));
  assert.throws(() => convert([row({}),row({})]));
});
test('Preserve IDs and remove tracking parameters', () => {
  const company = convert([row({Website:'https://example.org/path?utm_source=ig&foo=bar#section'})], [{name:'Example',id:'stable-id'}]).companies[0];
  assert.equal(company.id,'stable-id');
  assert.equal(company.website,'https://example.org/path?foo=bar#section');
});
