import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';

function database() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  const dir = new URL('./server/drizzle/', import.meta.url);
  for (const file of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(file, dir), 'utf8'));
  db.exec('PRAGMA foreign_keys=ON');
  db.exec(`
    INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt) VALUES
      ('u1','Follower','u1@example.test',1,1,1),('u2','Non-follower','u2@example.test',1,1,1),('u3','Other project','u3@example.test',1,1,1);
    INSERT INTO projects(id,name,slug) VALUES ('p1','Project 1','p1'),('p2','Project 2','p2');
    INSERT INTO project_members(id,project_id,user_id) VALUES ('m1','p1','u1'),('m2','p1','u2'),('m3','p2','u3');
    INSERT INTO tasks(id,project_id,title,"order",status,priority) VALUES ('t1','p1','Feature 1',1,'Planned','Medium'),('t2','p2','Feature 2',1,'Planned','Medium');
    INSERT INTO products(id,project_id,name,key) VALUES ('prod1','p1','Product 1','PROD');
    INSERT INTO product_releases(id,project_id,product_id,version,name,status) VALUES ('rel1','p1','prod1','1.0','Release 1','planned');
    INSERT INTO task_followers(id,project_id,task_id,user_id) VALUES ('f1','p1','t1','u1'),('f2','p2','t2','u3');
  `);
  return db;
}

const rows = (db, user = 'u1', project = 'p1') => db.prepare('SELECT * FROM feature_notifications WHERE project_id=? AND user_id=? ORDER BY kind').all(project, user);
const check = (name, fn) => test(name, () => { const db = database(); try { fn(db); } finally { db.close(); } });

check('status event creates notification for follower only', db => {
  db.exec("UPDATE tasks SET status='In Progress' WHERE project_id='p1' AND id='t1'");
  assert.equal(rows(db).length,1); assert.equal(rows(db)[0].kind,'status');
  assert.match(rows(db)[0].message,/In Progress/);
  assert.equal(rows(db,'u2').length,0); assert.equal(rows(db,'u3','p2').length,0);
});
check('priority event creates notification', db => {
  db.exec("UPDATE tasks SET priority='High' WHERE project_id='p1' AND id='t1'");
  assert.equal(rows(db)[0].kind,'priority'); assert.match(rows(db)[0].message,/High/);
});
check('unchanged status/priority produces no event', db => {
  db.exec("UPDATE tasks SET status='Planned',priority='Medium' WHERE id='t1'");
  assert.equal(rows(db).length,0);
});
check('comment event is persisted without exposing comment body', db => {
  db.exec("INSERT INTO task_comments(id,project_id,task_id,user_id,content) VALUES ('c1','p1','t1','u2','secret comment')");
  assert.equal(rows(db)[0].kind,'comment'); assert.doesNotMatch(rows(db)[0].message,/secret/);
});
check('release assignment, release status and unassignment are events', db => {
  db.exec("UPDATE tasks SET release_id='rel1' WHERE id='t1'");
  db.exec("UPDATE product_releases SET status='released' WHERE id='rel1'");
  db.exec("UPDATE tasks SET release_id=NULL WHERE id='t1'");
  assert.equal(rows(db).length,3); assert.ok(rows(db).every(row => row.kind==='release'));
});
check('duplicate follows rejected', db => {
  assert.throws(() => db.exec("INSERT INTO task_followers VALUES ('dup','p1','t1','u1')"));
});
check('unfollow stops future events', db => {
  db.exec("DELETE FROM task_followers WHERE project_id='p1' AND task_id='t1' AND user_id='u1'");
  db.exec("UPDATE tasks SET status='Released' WHERE id='t1'");
  assert.equal(rows(db).length,0);
});
check('removed project member does not receive further events', db => {
  db.exec("DELETE FROM project_members WHERE project_id='p1' AND user_id='u1'");
  db.exec("UPDATE tasks SET priority='High' WHERE id='t1'");
  assert.equal(rows(db).length,0);
});
check('mark read uses project and user scoping and persists', db => {
  db.exec("UPDATE tasks SET status='Released' WHERE id='t1'");
  const row=rows(db)[0]; assert.equal(row.read_at,null);
  const mark=db.prepare('UPDATE feature_notifications SET read_at=123 WHERE id=? AND project_id=? AND user_id=?');
  assert.equal(mark.run(row.id,'p1','u2').changes,0);
  assert.equal(mark.run(row.id,'p2','u1').changes,0);
  assert.equal(mark.run(row.id,'p1','u1').changes,1);
  assert.equal(rows(db)[0].read_at,123);
});
check('transaction rollback preserves consistency', db => {
  db.exec("BEGIN; UPDATE tasks SET status='Released' WHERE id='t1'; ROLLBACK;");
  assert.equal(rows(db).length,0);
});
check('deleting feature removes subscriptions and notifications', db => {
  db.exec("UPDATE tasks SET status='Released' WHERE id='t1'");
  db.exec("DELETE FROM tasks WHERE id='t1'");
  assert.equal(rows(db).length,0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM task_followers WHERE task_id='t1'").get().n,0);
});
