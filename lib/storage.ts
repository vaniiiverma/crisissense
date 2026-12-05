import type { Incident, Resource } from './contracts';
import type { Locale } from './i18n';

export interface Workspace {
  schema: 1;
  incidents: Incident[];
  locale: Locale;
  inventory: Record<Resource, number>;
}

const key = 'working-session';

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('crisissense', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspaces');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function readWorkspace(): Promise<Workspace | null> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = database.transaction('workspaces', 'readonly');
    const request = tx.objectStore('workspaces').get(key);
    tx.oncomplete = () => database.close();
    tx.onabort = () => database.close();
    request.onsuccess = () => {
      const data = request.result as Workspace | undefined;
      resolve(data?.schema === 1 && Array.isArray(data.incidents) ? data : null);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function saveWorkspace(workspace: Workspace) {
  const database = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const tx = database.transaction('workspaces', 'readwrite');
    tx.objectStore('workspaces').put(workspace, key);
    tx.oncomplete = () => { database.close(); resolve(); };
    tx.onabort = () => { database.close(); reject(tx.error); };
  });
}
