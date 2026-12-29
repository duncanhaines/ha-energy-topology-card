"""Reproduce the independently drawn, owner-approved Balanced crescent.

Only circular geometry is used; no third-party icon coordinates or assets.
The sampled bounds (including the rounded 1.8-unit stroke) centre the artwork
in the existing 24-unit viewBox. Production is the resulting static SVG path.
"""
import math
from pathlib import Path

R, r, d, deg, weight = 9.15, 8.8, 7.5, -45, 1.8
th = math.radians(deg)
u = (math.cos(th), math.sin(th))
v = (-u[1], u[0])
a = (R*R-r*r+d*d)/(2*d)
h = math.sqrt(R*R-a*a)
A = (a*u[0]-h*v[0], a*u[1]-h*v[1])
B = (a*u[0]+h*v[0], a*u[1]+h*v[1])
inner = (d*u[0], d*u[1])
def arc(c,rad,p,q,cw):
    x,y = (math.atan2(t[1]-c[1],t[0]-c[0]) for t in (p,q))
    delta = (y-x)%(2*math.pi) if cw else -((x-y)%(2*math.pi))
    return [(c[0]+rad*math.cos(x+delta*i/2000),
             c[1]+rad*math.sin(x+delta*i/2000)) for i in range(2001)], abs(delta)>math.pi
outer, large_outer = arc((0,0),R,A,B,False)
bite, large_inner = arc(inner,r,B,A,True)
assert large_outer and not large_inner
X,Y = zip(*(outer+bite))
dx,dy = (12-(min(z)+max(z))/2 for z in (X,Y))
bounds = min(X)+dx-weight/2,min(Y)+dy-weight/2,max(X)+dx+weight/2,max(Y)+dy+weight/2
assert min(bounds)>=1 and max(bounds)<=23
pt = lambda p:f'{p[0]+dx:.2f} {p[1]+dy:.2f}'
path=f'M{pt(A)} A{R} {R} 0 1 0 {pt(B)} A{r} {r} 0 0 1 {pt(A)}Z'
source=(Path(__file__).resolve().parents[1]/'src/topology/icons.mjs').read_text()
assert "const SOLAR_NIGHT_OUTLINE_PATH='"+path+"';" in source
assert 'stroke-width="1.8"' in source
print('PASS: original geometry reproduces exact approved path; stroked bounds',tuple(round(x,2) for x in bounds))
