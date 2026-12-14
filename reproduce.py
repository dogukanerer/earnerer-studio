"""Offline V4/V5/V5.1 replay. Decimal recurrence, independent of the JS implementation."""
import datetime as dt, json, math, re, sys, urllib.parse
from decimal import Decimal as D, localcontext, ROUND_FLOOR, ROUND_CEILING

def check(ok):
    if not ok:raise ValueError('Invalid scenario')

def number(v,hi=10**6,lo=0,integer=False):
    check(type(v) in (int,float) and math.isfinite(v) and lo<=v<=hi and (not integer or int(v)==v))

def shape(v,required,extra=''):
    check(type(v)==dict and set(required.split())<=set(v)<=set((required+' '+extra).split()))

def stamp(t):
    check(type(t)==str and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z',t))
    check(dt.datetime.fromisoformat(t[:-1]+'+00:00')<=dt.datetime.now(dt.timezone.utc))

def validate(s,old=False):
    shape(s,'tasks fixed sale fee retry budget mixed stages','' if old else 'processing edited')
    number(s['tasks'],integer=True);number(s['retry'],10,1,True)
    for k in ('fixed','sale','fee'):number(s[k])
    number(s['budget'],10**12);number(s.get('processing',0),100)
    if 'edited' in s:stamp(s['edited'])
    check(type(s['mixed'])==bool and type(s['stages'])==list and 1<=len(s['stages'])<=20)
    ids=set();rails=set()
    for q in s['stages']:
        shape(q,'name terms date id rail calls lo hi success','' if old else 'extra attempts charge latency url')
        for v in [q['name'],q['terms'],q.get('url','')]:
            check(type(v)==str and len(v.encode('utf-16-le'))<=240 and not re.search(r'[\x00-\x1f]',v))
        if q.get('url'):
            u=urllib.parse.urlsplit(q['url'])
            check(u.scheme=='https' and u.hostname and u.port in (None,443) and not re.search(r'[\s@\\]',q['url']))
        check(q['name'].strip() and re.fullmatch('[a-z0-9-]{1,60}',q['id']) and (old or q['id'] not in ids))
        ids.add(q['id']);stamp(q['date']);rails.add(q['rail'])
        check(q['rail'] in ['manual','gateway','vanilla / permit2','vanilla / eip3009'])
        number(q['calls'],10000,1,True);number(q['lo'],1000);number(q['hi'],1000,q['lo']);number(q['success'],100)
        number(q.get('extra',0));number(q.get('latency',0));number(q.get('attempts',0),10,0,True)
        check(q.get('charge','all') in ('all','success'))
    check(s['mixed'] or len(rails)==1)

def calculate(s,old=False):
    validate(s,old)
    with localcontext() as ctx:
        ctx.prec=55
        ctx.Emin=-99999999
        reach=D(1);unit=[D(0),D(0)];upper=latency=D(0);stages=[]
        fixed,budget,fee,price=[D(str(s[k])) for k in ('fixed','budget','fee','sale')]
        keep=1-D(str(s.get('processing',0)))/100
        for q in s['stages']:
            p=D(str(q['success']))/100
            attempts=success=D(0);remaining=D(1)
            r=int(q.get('attempts') or s['retry']);n=int(q['calls'])
            for _ in range(r):
                attempts+=remaining
                success+=remaining*p
                remaining*=1-p
            calls=D(0);start=reach
            for _ in range(n):
                calls+=start
                start*=success
            tries=calls*attempts;only=q.get('charge')=='success'
            charged=calls*success if only else tries
            stages.append(dict(reach=reach,attempts=tries,charged=charged))
            overhead=fee+D(str(q.get('extra',0)))
            for i,k in enumerate(['lo','hi']):unit[i]+=charged*D(str(q[k]))+tries*overhead
            upper+=n*((1 if only else r)*D(str(q['hi']))+r*overhead)
            latency+=tries*D(str(q.get('latency',0)))
            reach=start
        count=D(str(s['tasks']));done=reach*count
        revenue=done*price*keep
        costs=[count*x+fixed for x in unit]
        margins=[reach*price*keep-x for x in unit]
        def bounded(x):return float(x) if math.isfinite(float(x)) else None
        def thresh(m,k):
            if not m and not fixed and reach:return 0
            if m<=0:return None
            v=fixed*k/m
            if v>2**53-1:return None
            return int(v.to_integral_value(rounding=ROUND_CEILING))
        def capacity(x):
            if budget<fixed:return 0
            return min(10**6,int(((budget-fixed)/x).to_integral_value(rounding=ROUND_FLOOR))) if x else None
        def cost_per(den):return [bounded(x/den) if den and float(den)>0 else None for x in costs]
        result=dict(completed=done,revenue=revenue,cost=costs,profit=[revenue-v for v in reversed(costs)],breakEven=cost_per(done*keep),perCompletion=cost_per(done),required=[thresh(m,reach) for m in margins],starts=[thresh(m,1) for m in margins],capacity=[capacity(x) for x in unit[::-1]],budgetState='infeasible' if fixed>budget else 'unbounded' if not unit[1] else 'partial' if not unit[0] else 'bounded',contribution=margins[::-1],upper=fixed+count*upper,latency=latency,underflow=bool(reach and not float(reach)),stages=stages)
        return json.loads(json.dumps(result,default=float,allow_nan=False))

def replay(raw):
    check(len(raw)<=65536)
    def distinct(pairs):
        obj=dict(pairs);check(len(obj)==len(pairs));return obj
    x=json.loads(raw.decode('utf8'),parse_constant=lambda _:check(False),object_pairs_hook=distinct)
    shape(x,'version input','at units source formula output')
    check(x['version'] in ('earnerer-studio/5.1', 'earnerer/5.0', 'earnarc/4.0'))
    if 'at' in x:stamp(x['at'])
    return calculate(x['input'],x['version']=='earnarc/4.0')

if __name__=='__main__':
    try:
        with open(sys.argv[1],'rb') as f:print(json.dumps(replay(f.read(65537)),allow_nan=False))
    except (ValueError,TypeError,ArithmeticError,RecursionError,IndexError,OSError):
        sys.exit('Invalid or unreadable scenario')
