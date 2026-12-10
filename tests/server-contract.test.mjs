import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const document = JSON.parse(await readFile(new URL('../contracts/server/v1/openapi.json', import.meta.url), 'utf8'));
const campaignPath = '/v1/campaigns/{campaignId}';
const snapshot = document.paths[campaignPath].get;
const orders = document.paths[`${campaignPath}/orders`].post;
const reports = document.paths[`${campaignPath}/reports`].get;
const operations = [snapshot, orders, reports];
const ajv = new Ajv2020({strict: true, strictRequired: false});
addFormats(ajv);

// Compile OpenAPI component references in an ordinary JSON Schema 2020-12 document.
const defs = JSON.parse(JSON.stringify(document.components.schemas).replaceAll('#/components/schemas/', '#/$defs/'));
const validators = Object.fromEntries(Object.keys(defs).map(name => [name, ajv.compile({$defs: defs, $ref: `#/$defs/${name}`})]));
const body = message => message.content['application/json'];

function resolve(node) {
  if (!node.$ref) return node;
  assert.ok(node.$ref.startsWith('#/components/'), `Unsupported contract reference ${node.$ref}`);
  const target = node.$ref.slice(2).split('/').reduce((value, key) => value?.[key], document);
  assert.ok(target, `Missing ${node.$ref}`);
  return target;
}

test('each campaign operation declares player authentication, authority and resource scope', () => {
  assert.match(document.openapi, /^3\.1\./);
  assert.deepEqual(document.security, [{playerSession: []}]);
  assert.equal(document.components.securitySchemes.playerSession.scheme, 'bearer');
  assert.deepEqual(operations.map(operation => operation['x-required-permission']), ['campaign:read', 'campaign:order', 'campaign:read']);
  for (const path of Object.values(document.paths)) {
    const scope = path.parameters.find(parameter => parameter.in === 'path' && parameter.name === 'campaignId');
    assert.equal(scope.required, true);
    assert.equal(resolve(scope.schema).format, 'uuid');
  }
  for (const operation of operations) {
    assert.equal(operation.security, undefined); // All operations inherit the required player session.
    for (const status of ['401', '403', '404']) assert.ok(resolve(operation.responses[status]));
  }
  const key = orders.parameters.find(parameter => parameter.in === 'header' && parameter.name === 'Idempotency-Key');
  assert.equal(key.required, true);
  assert.equal(key.schema.format, 'uuid');
  assert.equal(orders.requestBody.required, true);
  assert.equal(reports.parameters.find(p => p.name === 'limit').schema.maximum, 100);
});

test('all documented request, result and error examples satisfy their wire schemas', () => {
  for (const operation of operations) {
    const messages = [...Object.values(operation.responses)];
    if (operation.requestBody) messages.push(operation.requestBody);
    for (const message of messages) {
      const media = body(resolve(message));
      const validate = validators[media.schema.$ref.split('/').at(-1)];
      const examples = 'example' in media ? [media.example] : Object.values(media.examples).map(e => e.value);
      assert.ok(examples.length > 0);
      for (const example of examples) assert.ok(validate(example), JSON.stringify(validate.errors));
    }
  }
});

test('snapshot, order receipt and resulting report share stable resource IDs and advance the revision', () => {
  const before = body(snapshot.responses[200]).example;
  const command = body(orders.requestBody).example;
  const receipt = body(orders.responses[201]).example;
  const page = body(reports.responses[200]).example;
  const [report] = page.items;
  assert.equal(command.expectedRevision, before.revision);
  assert.ok(before.armies.some(army => army.id === command.armyId));
  assert.ok(before.tiles.some(tile => tile.id === command.tileId));
  assert.equal(receipt.campaignId, before.campaignId);
  assert.equal(page.campaignId, before.campaignId);
  assert.ok(before.revision < receipt.revision && receipt.revision < page.atRevision);
  assert.ok(Date.parse(receipt.acceptedAt) <= Date.parse(receipt.arrivesAt));
  assert.ok(Date.parse(receipt.arrivesAt) <= Date.parse(report.resolvedAt));
  assert.ok(report.orderIds.includes(receipt.orderId));
  assert.equal(report.tileId, command.tileId);
  assert.equal(report.season, before.season);
});

test('wire schemas reject client authority, invalid IDs, ambiguous outcomes and malformed concurrency errors', () => {
  const command = body(orders.requestBody).example;
  const receipt = body(orders.responses[201]).example;
  const [report] = body(reports.responses[200]).example.items;
  for (const change of [{expectedRevision: -1}, {expectedRevision: null}, {playerId: 'another-player'}, {serverTime: receipt.arrivesAt}, {cost: 0}]) {
    assert.equal(validators.IssueOrder({...command, ...change}), false);
  }
  assert.equal(validators.OrderReceipt({...receipt, orderId: 'wrong'}), false);
  assert.equal(validators.OrderReceipt({...receipt, arrivesAt: '2026-02-30T01:00:00Z'}), false);
  const {strength, ...nonCombat} = report;
  assert.ok(strength);
  assert.equal(validators.Report(nonCombat), false);
  assert.equal(validators.Report({...nonCombat, result: 'withdrawn'}), true);
  assert.equal(validators.Report({...report, result: 'withdrawn'}), false);
  assert.equal(validators.Error({code: 'REVISION_CONFLICT', message: 'refresh'}), false);
  assert.equal(validators.Error({code: 'KEY_REUSED', message: 'duplicate', currentRevision: 42}), false);
});
