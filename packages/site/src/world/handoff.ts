const open = () => new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open('silk-reel', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('board') }
  r.onsuccess = () => { resolve(r.result) }
  r.onerror = () => { reject(r.error ?? new Error('This browser has no storage for the board.')) }
})

export const keepBoard = (file: File): Promise<void> => open().then((db) => new Promise<void>((resolve, reject) => {
  const tx = db.transaction('board', 'readwrite')
  tx.objectStore('board').put(file, 'last')
  tx.oncomplete = () => { resolve() }
  tx.onerror = () => { reject(tx.error ?? new Error('The board was not kept.')) }
}))

export const takeBoard = (): Promise<File | undefined> => open().then((db) => new Promise<File | undefined>((resolve) => {
  const store = db.transaction('board', 'readwrite').objectStore('board')
  const get = store.get('last')
  get.onsuccess = () => { store.delete('last'); resolve(get.result as File | undefined) }
  get.onerror = () => { resolve(undefined) }
}), () => undefined)
