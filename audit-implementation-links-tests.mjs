import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { safeParse } from 'valibot';
import { createImplementationLinkSchema } from './server/src/schemas/traceability.ts';

const valid = { projectId: 'p1', system: 'GitHub', identifier: 'PR #42', title: 'Implement story', url: 'https://example.test/pull/42' };
for (const [name, input, expected] of [
  ['accepts GitHub reference', valid, true],
  ['accepts other systems and optional status', {...valid, system: 'Jira', identifier: 'DEMO-1', status: 'In progress'}, true],
  ['rejects blank system', {...valid, system: ' '}, false],
  ['rejects missing project', {...valid, projectId: ''}, false],
  ['rejects empty ID', {...valid, identifier: ''}, false],
  ['rejects empty title', {...valid, title: ''}, false],
  ['rejects javascript URL', {...valid, url: 'javascript:alert(1)'}, false],
  ['rejects data URL', {...valid, url: 'data:text/html,test'}, false],
  ['rejects malformed URL', {...valid, url: 'not-url'}, false],
  ['rejects credentials in URL', {...valid, url: 'https://user:pass@example.test'}, false],
]) test(name, () => assert.equal(safeParse(createImplementationLinkSchema, input).success, expected));

test('all migrations apply; links persist, prevent duplicate URLs and cascade on task deletion', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  try {
    const dir = new URL('./server/drizzle/', import.meta.url);
    for (const file of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(file, dir), 'utf8'));
    db.exec('PRAGMA foreign_keys=ON');
    db.exec("INSERT INTO projects(id,name,slug) VALUES ('p1','Project 1','p1'),('p2','Project 2','p2')");
    db.exec('INSERT INTO tasks(id,project_id,title,"order") VALUES (\'t1\',\'p1\',\'Story one\',1),(\'t2\',\'p2\',\'Story two\',1)');
    const insert = db.prepare('INSERT INTO task_implementation_links(id,project_id,task_id,system,identifier,title,url) VALUES (?,?,?,?,?,?,?)');
    insert.run('l1','p1','t1','GitHub','PR #1','Story one','https://example.test/pull/1');
    assert.throws(() => insert.run('duplicate','p1','t1','GitHub','PR #1','Duplicate','https://example.test/pull/1'));
    insert.run('l2','p2','t2','Jira','DEMO-1','Story two','https://example.test/pull/1');
    const find = db.prepare('SELECT * FROM task_implementation_links WHERE project_id=? AND task_id=?');
    assert.equal(find.all('p1','t1').length,1);
    assert.equal(find.all('p1','t2').length,0);
    assert.equal(find.all('p2','t2').length,1);
    assert.throws(() => insert.run('missing','p1','missing','GitHub','PR #3','Invalid','https://example.test/pull/3'));
    db.exec("DELETE FROM tasks WHERE id='t1'");
    assert.equal(find.all('p1','t1').length,0);
    assert.equal(find.all('p2','t2').length,1);
  } finally { db.close(); }
});
