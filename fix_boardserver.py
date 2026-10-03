import re

index = open('server/src/index.ts').read()

new_imports = """
import { routePartykitRequest } from "partyserver";
import { YjsDocument } from "y-partyserver";
import { applyUpdate, encodeStateAsUpdate } from "yjs";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./db/schema";
import { eq, asc } from "drizzle-orm";
"""

index = index.replace("""
import { routePartykitRequest } from "partyserver";
import { YjsDocument } from "y-partyserver";
import { applyUpdate, encodeStateAsUpdate } from "yjs";
""", new_imports)

new_class = """
// Our new real-time BoardServer for CRDT state
export class BoardServer extends YjsDocument<any> {
  async onLoad() {
    // Load the document state from the Durable Object's built-in storage
    const state = await this.ctx.storage.get("yjs_state");
    if (state instanceof Uint8Array) {
      applyUpdate(this.document, state);
    }
    
    // Seed columns from D1 Database if Yjs columns array is empty
    const yCols = this.document.getArray('columns');
    if (yCols.length === 0) {
      const boardId = this.name.replace('board-', '');
      const db = drizzle(this.env.DB, { schema });
      const cols = await db.select().from(schema.columns).where(eq(schema.columns.boardId, boardId)).orderBy(asc(schema.columns.order));
      if (cols.length > 0) {
        this.document.transact(() => {
          yCols.insert(0, cols);
        });
        const newState = encodeStateAsUpdate(this.document);
        await this.ctx.storage.put("yjs_state", newState);
      }
    }
  }

  async onSave() {
    // Save the document state to the Durable Object's built-in storage
    const state = encodeStateAsUpdate(this.document);
    await this.ctx.storage.put("yjs_state", state);
    
    // Sync columns back to D1 Database
    const boardId = this.name.replace('board-', '');
    const db = drizzle(this.env.DB, { schema });
    const yCols = this.document.getArray('columns').toJSON();
    
    if (yCols.length > 0) {
      // D1 doesn't easily support bulk upsert with returning or complex merge in one go cleanly for this setup,
      // so we iterate. Since columns are few, this is fine.
      for (const col of yCols) {
        const existing = await db.select().from(schema.columns).where(eq(schema.columns.id, col.id)).get();
        if (existing) {
          await db.update(schema.columns).set({
            name: col.name,
            order: col.order,
            color: col.color
          }).where(eq(schema.columns.id, col.id));
        } else {
          await db.insert(schema.columns).values({
            id: col.id,
            boardId: boardId,
            name: col.name,
            order: col.order,
            color: col.color
          });
        }
      }
      
      // Delete any columns in DB that are no longer in Yjs
      const dbCols = await db.select().from(schema.columns).where(eq(schema.columns.boardId, boardId));
      for (const dbCol of dbCols) {
        if (!yCols.find((c: any) => c.id === dbCol.id)) {
          await db.delete(schema.columns).where(eq(schema.columns.id, dbCol.id));
        }
      }
    }
  }

  async onConnect(conn: any, ctx: any) {
    // We can add auth checks here in the future
    return super.onConnect(conn, ctx);
  }
}
"""

index = re.sub(r'// Our new real-time BoardServer for CRDT state\nexport class BoardServer extends YjsDocument<any> \{.*?\n\}\n', new_class, index, flags=re.DOTALL)

open('server/src/index.ts', 'w').write(index)

