// Shared cumulative series interpolation and deltas. Existing costAt/costDelta names retained for compatibility with internal test exports.
function costAt(pts,t){if(!pts.length||t<pts[0][0]||t>pts.at(-1)[0])return null;let i=pts.findIndex(p=>p[0]>=t);if(i<0)return null;const b=pts[i],a=pts[Math.max(0,i-1)];return b[0]===t||a[0]===b[0]?b[1]:a[1]+(b[1]-a[1])*(t-a[0])/(b[0]-a[0]);}

function costDelta(pts,a,b){const x=costAt(pts,a),y=costAt(pts,b);return x==null||y==null||y<x?null:y-x;}

export { costAt, costDelta };
