import { STATUS_META } from '../data/creatures.js';

export function sanitizeLiftlingCondition(raw) {
  const status = raw?.status !== 'rallied' && Object.hasOwn(STATUS_META, raw?.status) ? raw.status : null;
  return {
    hpLost: Math.max(0, Math.min(100000, Number.isInteger(raw?.hpLost) ? raw.hpLost : 0)),
    fainted: raw?.fainted === true,
    status,
    statusTurns: status ? Math.max(0, Math.min(3, Number.isInteger(raw?.statusTurns) ? raw.statusTurns : 0)) : 0,
    updatedAt: Math.max(0, Number.isFinite(raw?.updatedAt) ? raw.updatedAt : 0)
  };
}

export function liftlingHealth(db, uid, maxHp) {
  const condition = db.liftlingCondition?.[uid];
  return {
    hp: condition?.fainted ? 0 : Math.max(1, maxHp - (condition?.hpLost || 0)),
    fainted: condition?.fainted || false,
    status: condition?.status || null,
    statusTurns: condition?.statusTurns || 0
  };
}
