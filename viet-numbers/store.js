/**
 * Progress kept in the browser (IndexedDB): the milestones the learner has crossed.
 * One record per milestone, { milestoneId, skipped, crossedAt }. Insert-only: the first crossing wins.
 * Exposes: window.Store = { crossed, markCrossed }
 */
(function () {
    'use strict';

    const DB_NAME = 'viet-numbers', DB_VERSION = 1, CROSSED = 'crossed';
    let dbPromise = null;

    function open() {
        if (!dbPromise) {
            dbPromise = new Promise((resolve, reject) => {
                const req = indexedDB.open(DB_NAME, DB_VERSION);
                req.onupgradeneeded = () => req.result.createObjectStore(CROSSED, { keyPath: 'milestoneId' });
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            dbPromise.catch(() => { dbPromise = null; });
        }
        return dbPromise;
    }

    // Runs fn(store) in one transaction; resolves with the request's result once the transaction is done.
    async function tx(mode, fn) {
        const db = await open();
        return new Promise((resolve, reject) => {
            const t = db.transaction(CROSSED, mode), req = fn(t.objectStore(CROSSED));
            t.oncomplete = () => resolve(req.result);
            t.onerror = t.onabort = () => reject(t.error);
        });
    }

    /** Every crossed milestone (empty when there are none). */
    const crossed = () => tx('readonly', s => s.getAll());

    /** Records a crossing unless that milestone is already crossed. Never throws: progress is best-effort. */
    function markCrossed(milestoneId, skipped) {
        return tx('readwrite', s => {
            const req = s.get(milestoneId);
            req.onsuccess = () => {
                if (!req.result) s.add({ milestoneId, skipped: !!skipped, crossedAt: new Date().toISOString() });
            };
            return req;
        }).catch(e => console.warn('Could not save progress:', e));
    }

    window.Store = { crossed, markCrossed };
})();
