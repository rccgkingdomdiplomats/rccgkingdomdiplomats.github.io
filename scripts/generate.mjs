// Keeps firestore.rules and firestore.indexes.json in step with the app's configuration.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

export function rulesBlock() {
  const data = JSON.parse(read('src/config/permissions.json'));
  // A chain of conditions, so each check evaluates only the matching role's list.
  // (A map literal is rebuilt on every call and exhausts Firestore's 1000-expression limit.)
  const chain = (obj) => Object.entries(obj).map(([k, v]) => `role == '${k}' ? [${v.map((x) => `'${x}'`).join(',')}]`).join('\n        : ') + '\n        : []';
  return `// GENERATED:START
    function rolePerms(role) {
      return ${chain(data.roles)};
    }
    function assignable(role) {
      return ${chain(data.assignable)};
    }
    function orgWideRoles() { return [${data.orgWide.map((r) => `'${r}'`).join(',')}]; }
    // GENERATED:END`;
}

export const withBlock = (rules) => rules.replace(/\/\/ GENERATED:START[\s\S]*?\/\/ GENERATED:END/, rulesBlock);

// collection -> [sort field, direction, equality fields used with it]
export const ORDERED = {
  members: ['fullName', 'ASCENDING', ['branchId']],
  visitors: ['createdAt', 'DESCENDING', ['branchId', 'assignedTo']],
  attendance: ['date', 'DESCENDING', ['branchId', 'personId', 'serviceId']],
  financialTransactions: ['date', 'DESCENDING', ['status']],
  auditLogs: ['at', 'DESCENDING', []],
};

export function indexes() {
  const out = [];
  for (const [collectionGroup, [field, order, equals]] of Object.entries(ORDERED)) {
    for (const eq of ['organizationId', ...equals]) {
      out.push({ collectionGroup, queryScope: 'COLLECTION', fields: [{ fieldPath: eq, order: 'ASCENDING' }, { fieldPath: field, order }] });
    }
  }
  out.push({ collectionGroup: 'meetings', queryScope: 'COLLECTION', fields: [{ fieldPath: 'organizationId', order: 'ASCENDING' }, { fieldPath: 'participantUids', arrayConfig: 'CONTAINS' }] });
  return { indexes: out, fieldOverrides: [] };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  writeFileSync(new URL('firestore.rules', root), withBlock(read('firestore.rules')));
  writeFileSync(new URL('firestore.indexes.json', root), JSON.stringify(indexes(), null, 2) + '\n');
  console.log('Updated firestore.rules and firestore.indexes.json');
}
