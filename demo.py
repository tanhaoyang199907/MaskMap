"""Generate an independent, facet-to-facet teaching layout with gdsfactory 9.51.
No input files, foundry cells, external layouts or design tables are needed.
All lengths in micrometres. This example is not a fabrication design.
"""
import math
import random

import gdsfactory as gf
import numpy as np

gf.gpdk.PDK.activate()
rng = random.Random(424879)
choose = rng.randint
layer = (1, 0)
chip = gf.Component("MaskMap_Synthetic")
edge = 2160
facet_length = choose(170, 265)
tip = choose(65, 113) * .002


def width(lo, hi):
    return .002 * choose(lo, hi)


def place(c, x, y):
    ref = chip << c
    ref.dmove((round(x, 3), round(y, 3)))


def bar(c, x1, x2, y, w1, w2=None):
    if w2 is None:
        w2 = w1
    assert x1 < x2
    c.add_polygon([(x1, y-w1/2), (x2, y-w2/2), (x2, y+w2/2), (x1, y+w1/2)], layer=layer)


def access(c, x, y, w, side, offset):
    """Run a straight lead and an inverse taper to a common dicing plane."""
    stop = side * edge - offset
    start = stop - side * facet_length
    assert (start-x)*side > 0
    bar(c, min(start,x), max(start,x), y, w)
    bar(c, min(start,stop), max(start,stop), y, *( (w,tip) if side>0 else (tip,w) ))


def turn(p, r, angle):
    p.append(gf.path.arc(radius=r, angle=angle, npoints=max(81,int(abs(angle)*3)+1)))


def route(c, p, w, x, y):
    part = c << gf.path.extrude(p, layer=layer, width=w)
    part.dmove((x, y))
    return np.array([x, y]) + p.points[-1]


def resonator(kind, radius, length, rw, bw, gap, angle, idx, station, base, height):
    c = gf.Component(f"{kind}_{idx:02d}")
    # Two semicircular walls and two optional straights. Seam at y=0.
    for sign in (-1, 1):
        a = np.linspace(0, math.pi, 481)
        half = np.vstack([np.column_stack([r*np.cos(t),sign*(length/2+r*np.sin(t))])
                          for t,r in [(a,radius+rw/2),(a[::-1],radius-rw/2)]])
        c.add_polygon(half, layer=layer)
    if length:
        for x in (-radius, radius):
            bar(c, x-rw/2, x+rw/2, 0, length)
    # Propagate down the right side. A reverse bend on each end returns
    # a pulley to the vertical tangent before each 90 degree fan-out.
    bend = choose(29, 42)
    inner = radius+(rw+bw)/2+gap
    a = math.radians(angle/2)
    transition = choose(25, 38)
    flank = height-bend-(inner+transition)*math.sin(a)
    assert flank > 0
    p = gf.Path()
    turn(p,bend,-90)
    p.append(gf.path.straight(length=flank))
    if angle:
        turn(p,transition,angle/2)
        turn(p,inner,-angle)
        turn(p,transition,angle/2)
    p.append(gf.path.straight(length=flank))
    turn(p,bend,90)
    start = inner-(inner+transition)*(1-math.cos(a))-bend
    end = route(c,p,bw,start,height)
    assert np.allclose(end,[start+2*bend,-height])
    access(c,start,height,bw,-1,station)
    access(c,*end,bw,1,station)
    c.flatten(merge=False)
    place(c,station,base)


def bank(kind,r,length,count,gap0,step):
    global cursor
    h = r + length/2 + 57
    pitch = choose(10,14)
    grid = np.linspace(-1360,1360,count)
    for i,station in enumerate(grid):
        rw = width(352,473) if not i%4 else width(495,610)
        bw = width(217,340)
        angle = 2*choose(10,24) if kind.startswith("Pulley") else 0
        resonator(kind,r,length,rw,bw,gap0+i*step,angle,i+1,round(station,3),cursor+h+i*pitch,h)
    cursor += 2*h+(count-1)*pitch+60


# Several pitches and optical lengths, all rows addressed at the same facets.
cursor = 0
for kind,r,length,count in [
    ("Track",choose(31,43),choose(54,83),13),
    ("PulleyA",choose(24,36),0,17), ("PointA",choose(39,51),0,15),
    ("PulleyB",choose(61,74),0,13), ("PointB",choose(86,102),0,11)]:
    bank(kind,r,length,count,width(60,102),width(8,15))


def fan(c,x,y,w,sx,sy,offset):
    """Smooth S bend from the interaction region to a separate facet port."""
    p=gf.Path()
    radius=choose(50,81)
    angle=math.degrees(math.acos(1-(19-abs(y))/(2*radius)))
    turn(p,radius,angle*sy*sx)
    turn(p,radius,-angle*sy*sx)
    if sx<0:
        p.rotate(180)
    end=route(c,p,w,x,y)
    assert abs(end[1]-19*sy)<.001
    access(c,*end,w,sx,offset)


for kind in ("ADC","MMI"):
    for i in range(5):
        c=gf.Component(f"{kind}_{i+1}")
        offset=(i-2)*310
        half=choose(23,67)
        if kind=="MMI":
            h=choose(8,13)
            bar(c,-half,half,0,h)
            w=width(310,510)
            arms=[(s*h*.27,w) for s in (-1,1)]
        else:
            bottom,top,gap=width(215,305),width(370,490),width(85,177)
            arms=[(-(bottom+gap)/2,bottom),((top+gap)/2,top)]
            for y,w in arms:
                bar(c,-half,half,y,w)
        for y,w in arms:
            for side in (-1,1):
                start=half
                if kind=="MMI":
                    start+=24
                    bar(c,*sorted([side*half,side*start]),y,*((2.2,w) if side>0 else (w,2.2)))
                fan(c,start*side,y,w,side,1 if y>0 else -1,offset)
        c.flatten(merge=False)
        place(c,offset,cursor)
        cursor+=58
    cursor+=28


def mirror(c,x,n,pitch,w,amp,chirp):
    t=np.linspace(0,1,8*n+1)
    y=w/2+amp*np.sin(2*math.pi*(n*t+chirp*t*(1-t)))*np.sin(math.pi*t)
    xx=x+n*pitch*t
    c.add_polygon(np.column_stack([np.r_[xx,xx[::-1]],np.r_[y,-y[::-1]]]),layer=layer)


for kind in ("DBR","CBG","FP","Straight"):
    for i in range(7):
        c=gf.Component(f"{kind}_{i+1}")
        w=width(363,682)
        offset=(i-3)*160 if kind!="Straight" else 0
        if kind=="Straight":
            bar(c,-edge+facet_length,edge-facet_length,0,w)
            for s in (-1,1):
                x=edge-facet_length
                bar(c,*sorted([s*x,s*edge]),0,*((w,tip) if s>0 else (tip,w)))
        else:
            pitch=width(169,255)
            amp=width(18,55)
            n=choose(131,204)
            if kind=="FP":
                d=choose(90,305)
                m=n if i%2 else n+choose(18,34)
                left,right=-d-n*pitch,d+m*pitch
                mirror(c,left,n,pitch,w,amp,0)
                bar(c,-d,d,0,w)
                mirror(c,d,m,pitch,w,amp,0)
            else:
                left,right=-n*pitch/2,n*pitch/2
                mirror(c,left,n,pitch,w,amp,choose(4,9) if kind=="CBG" else 0)
            access(c,left,0,w,-1,offset)
            access(c,right,0,w,1,offset)
        place(c,offset,cursor)
        cursor+=16
    cursor+=28

options=gf.kdb.SaveLayoutOptions()
options.gds2_write_timestamps=False
options.gds2_max_vertex_count=4090
chip.write_gds("MaskMap-demo.gds",save_options=options,with_metadata=False)

# Independent connectivity check on the serialized polygons. Each closed
# resonator must be isolated. Each access net spans both dicing planes.
layout = gf.kdb.Layout()
layout.read("MaskMap-demo.gds")
root = layout.top_cell()
region = gf.kdb.Region(root.begin_shapes_rec(layout.layer(*layer))).merged()
extent = round(edge/layout.dbu)
nets = [p.bbox() for p in region.each()]
through = [b for b in nets if b.left == -extent and b.right == extent]
assert len(through) == 69 + 10 + 5 + 28, len(through)
assert len(nets) == len(through) + 69, len(nets)
print(f"Verified {len(through)} through nets and {len(nets)-len(through)} isolated rings.")
