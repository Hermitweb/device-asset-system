import { getCurrentDb as _getDb, getCurrentType as _getCurrentType, getConfig as _getConfig } from './dbManager.js';

const dbProxy = new Proxy<any>({}, {
  get(target, prop: string | symbol, receiver) {
    const currentDb = _getDb();
    if (!currentDb) throw new Error('Database not connected');
    
    const value = currentDb[prop];
    
    if (typeof value === 'function') {
      return function (...args: any[]) {
        return value.apply(currentDb, args);
      };
    }
    
    return value;
  }
});

export {
  dbProxy as default,
  _getDb as getDb,
  _getCurrentType as getCurrentType,
  _getConfig as getConfig
};
