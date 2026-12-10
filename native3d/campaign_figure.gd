extends RefCounted
const Meshwork=preload("res://atelier_mesh.gd")
const Index=preload("res://campaign_face_index.gd")
const FerryCaptain=preload("res://shendu_figure.gd")
const WOMEN=["zhenshi","caiyan","bulianshi","sunshangxiang","fushou","huangyueying","tangji"]
const ELDERS=["huangzhong","huatuo","simayi","huangfusong","zhujun","zhangjiao","huanggai","yangbiao","luzhi","xunshuang","caiyong","wangyun","kongrong","handang","chengpu"]
const COURT=["caocao","xunyu","sunquan","liubei","liuxie","liuhong","simayi","luxun","zhouyu","lusu","huatuo","wangyun","yangbiao","caiyong","xunshuang","tangji","fushou","zhenshi","bulianshi","zhugeliang","guojia","maliang","caiyan","fazheng","huangyueying","chengong","simayi","jianyong","luzhi","kongrong","zhangjiao"]
const DYESTUFF={"魏":"#364f64","蜀":"#49604e","吴":"#863f37","群":"#684b50","汉":"#655573"}
const GOLD=Color("#9a7946")
const BONE=Color("#c9bba1")
const INK=Color("#242529")
const IRON=Color("#333e43")
const LEATHER=Color("#593a2d")
var b:=Meshwork.new()
var seed_id:=0
var riding:=false
var female:=false
var elder:=false
var court:=false
var skin:=Color("#c29575")
var hair:=INK
var dye:=Color("#48606a")
var lining:=Color("#562e2a")
var armour:=IRON
var gold:=GOLD
var identifier:=""
var cell:=0

func build(officer:Dictionary,material:Material,mounted:bool=false,battlefield_lod:bool=false) -> ArrayMesh:
	b.battlefield_lod=battlefield_lod
	riding=mounted
	identifier=str(officer.get("id","zhaoyun"))
	seed_id=identifier.hash()
	var metadata:Array=Index.FACES.get(identifier,Index.FACES.zhaoyun)
	cell=metadata[0]
	skin=metadata[1]
	female=identifier in WOMEN
	elder=identifier in ELDERS
	court=identifier in COURT or str(officer.get("role","")) in ["谋士","军师"]
	if identifier=="sunshangxiang":
		court=false
	var faction_color:=Color(DYESTUFF.get(str(officer.get("faction","")),"#3b5466"))
	dye=faction_color.lerp(Color(["#777054","#49586a","#635546","#65516a"][seed_id%4]),.26)
	if identifier=="zhaoyun":dye=Color("#546d7d")
	if identifier=="guanyu":dye=Color("#36594a")
	if identifier=="zhugeliang":dye=Color("#92918a")
	lining=Color(["#514747","#793d36","#343949","#5e533b"][seed_id%4])
	armour=Color(["#343c3d","#34424c","#4a4436","#303c38"][seed_id%4])
	gold=GOLD.lerp(Color("#a89878"),float(seed_id%7)*.08)
	hair=Color("#847d70") if elder else Color(["#302b28","#252527","#382f28"][seed_id%3])
	if identifier=="shendu":
		court=false
		dye=Color("#315655")
		lining=Color("#233d40")
		armour=Color("#34433f")
		gold=Color("#ad915c")
		hair=Color("#242225")
		skin=FerryCaptain.SKIN
	for side:float in [-1.,1.]:
		_boot(side)
	_robe()
	_sleeves_and_gear(str(officer.get("unit","cavalry")))
	_head()
	if identifier=="shendu":
		FerryCaptain.hair_and_mantle(b, hair, dye, gold)
		if material is ShaderMaterial:
			var portrait_material:=material.duplicate() as ShaderMaterial
			portrait_material.set_shader_parameter("faces",FerryCaptain.FACE)
			return b.finish(portrait_material,true)
		return b.finish(material,true)
	if identifier in ["zhangfei","guanyu","dongzhuo","huanggai","huangzhong","fazheng"] or (not female and seed_id%4==0):
		_beard()
	_headwear()
	return b.finish(material,true)

func _band(y:float,rx:float,rz:float,height:float,col:Color,kind:int,offset:float=0.) -> void:
	b.loft(Vector3.ZERO,[Vector4(y,rx,rz,offset),Vector4(y+height,rx,rz,offset)],col,kind)

func _boot(side:float) -> void:
	var x:=side*.108
	if riding:
		var knee:=Vector3(side*.293,.80,.105)
		var ankle:=Vector3(side*.301,.438,.08)
		b.rod(Vector3(side*.116,.98,0),knee,.102,.080,dye,b.SILK,16)
		b.rod(knee,ankle,.077,.048,LEATHER,b.HAIR,16)
		b.ball(ankle+Vector3(0,-.014,.047),Vector3(.062,.047,.099),LEATHER.darkened(.26),b.HAIR)
		return
	b.loft(Vector3(x,0,0),[Vector4(.045,.078,.134,.033),Vector4(.073,.076,.135,.033),Vector4(.117,.065,.090,.015),Vector4(.23,.055,.060,0),Vector4(.44,.069,.075,0),Vector4(.53,.077,.071,-.005)],LEATHER.darkened(.22),b.HAIR)
	b.loft(Vector3(x,0,0),[Vector4(.034,.079,.133,.034),Vector4(.051,.079,.137,.033)],Color("#403d39"),b.LACQUER)
	for y in [.24,.285,.33]:
		b.loft(Vector3(x,0,0),[Vector4(y,.066,.069,0),Vector4(y+.011,.066,.07,0)],LEATHER,b.HAIR)

func _robe() -> void:
	var hips:=.215 if not female else .198
	var shoulders:=.265 if not female else .213
	var floor_y:=.68 if riding else (.19 if court else .42)
	# Under-robe and saddle panels are built separately so their hems cast a shadow.
	b.loft(Vector3.ZERO,[Vector4(floor_y,.266,.185,-.016),Vector4(floor_y+.025,.268,.187,-.016),Vector4(.64,.225,.158,0),Vector4(.9,hips,.134,0),Vector4(1.00,.173,.115,0)],dye.darkened(.19),b.SILK,.076,64)
	b.loft(Vector3.ZERO,[Vector4(floor_y+.026,.269,.186,-.016),Vector4(floor_y+.04,.268,.186,-.016)],gold.darkened(.16),b.SILK,.075,64)
	b.loft(Vector3.ZERO,[Vector4(.97,.175,.122,0),Vector4(1.055,.183,.129,.003),Vector4(1.24,shoulders-.012,.142,.003),Vector4(1.36,shoulders-.024,.132,-.001),Vector4(1.413,.146,.106,-.005),Vector4(1.464,.076,.074,0)],dye,b.SILK,.040,64)
	if not court:
		b.loft(Vector3.ZERO,[Vector4(.67 if riding else .54,.238,.176,-.002),Vector4(.67,.235,.171,0),Vector4(.92,.208,.154,.003),Vector4(.98,.191,.142,0)],armour.darkened(.16),b.ARMOUR,.022,48)
		b.loft(Vector3.ZERO,[Vector4(1.019,.192,.146,.002),Vector4(1.085,.211,.158,.006),Vector4(1.245,shoulders-.004,.161,.005),Vector4(1.345,shoulders-.002,.149,.003),Vector4(1.378,.218,.129,.003)],armour,b.ARMOUR,0.,48)
		_band(1.336,.246 if not female else .205,.149,.013,gold,b.METAL,.003)
	# Overlapping lapels follow the breast surface so their sewn edges keep a
	# consistent thickness from the throat to the hip in profile and head-on.
	if not court and not b.battlefield_lod:
		_lamellae()
	FerryCaptain.folded_collar(b,lining,dye,gold)
	_lapel(Vector2(-.073,1.450),Vector2(.003,1.271),.042,lining)
	_lapel(Vector2(.062,1.452),Vector2(-.14,1.044),.058,lining)
	_lapel(Vector2(.077,1.445),Vector2(-.125,1.043),.004,gold.darkened(.24))
	if court:
		_lapel(Vector2(-.086,1.440),Vector2(-.011,1.268),.008,gold.darkened(.25))
		for i in range(3):
			_lapel(Vector2(-.03-i*.045,1.264-i*.016),Vector2(-.139-i*.006,1.19-i*.038),.009,dye.darkened(.20))
	else:
		for side:float in [-1.,1.]:
			_lapel(Vector2(side*.126,1.435),Vector2(side*.174,1.283),.036,LEATHER)
			var x:=side*.171
			b.ball(Vector3(x,1.305,_front(x,1.305)+.015),Vector3(.011,.013,.008),gold,b.METAL,12,6)
	_band(.963,.193,.144,.078,LEATHER,b.HAIR)
	_band(.963,.196,.146,.009,gold,b.METAL)
	_band(1.029,.194,.146,.009,gold,b.METAL)
	b.box(Vector3(0,.998,.15),Vector3(.073,.058,.022),gold,b.METAL)
	b.box(Vector3(0,.999,.164),Vector3(.049,.039,.010),Color("#465954"),b.LACQUER)
	for s:float in [-1.,1.]:
		var le:=.42 if s==-1 else .51
		b.quad(Vector3(s*.032,.978,.148),Vector3(s*.109,.976,.139),Vector3(s*.164,le,.166),Vector3(s*.092,le-.027,.183),lining,b.SILK)
		b.rod(Vector3(s*.08,.956,.151),Vector3(s*.125,le,.179),.004,.003,gold,b.SILK,6)
	if identifier!="shendu":
		_cape(shoulders)

func _front(x:float,y:float) -> float:
	var radius:float
	var depth:float
	if y>1.411:
		var t:=clampf((y-1.411)/.054,0,1)
		radius=lerpf(.159,.085,t)
		depth=lerpf(.110,.079,t)
	elif y>1.355:
		var t:=clampf((y-1.355)/.056,0,1)
		radius=lerpf(.251,.159,t)
		depth=lerpf(.151,.110,t)
	else:
		var t:=clampf((y-1.035)/.32,0,1)
		radius=lerpf(.204,.263,t)
		depth=lerpf(.152,.163,t)
	return depth*sqrt(maxf(.028,1.0-pow(x/radius,2)))+.016

func _lapel(a:Vector2,end:Vector2,width:float,col:Color) -> void:
	var normal:=(end-a).orthogonal().normalized()
	var offset:=.008 if width<.020 else .002
	for j in 12:
		var uv0:=a.lerp(end,j/12.)
		var uv1:=a.lerp(end,(j+1)/12.)
		var four:Array[Vector3]=[]
		for p:Vector2 in [uv0-normal*width*.5,uv0+normal*width*.5,uv1+normal*width*.5,uv1-normal*width*.5]:
			four.append(Vector3(p.x,p.y,_front(p.x,p.y)+offset))
		b.quad(four[0],four[1],four[2],four[3],col,b.SILK)

func _lamellae() -> void:
	# Bowed, rectangular iron lames overlap like a sewn cuirass. The rolled
	# lower edge and doubled cord are geometry, including in a close view.
	for row in range(7):
		var y:=1.038+.042*row
		for k in range(-8,9):
			var flank:=(k+.5*(row%2))*.025
			if absf(flank)>.19+row*.003:continue
			var left:=flank-.0115
			var right:=flank+.0115
			var c:=armour.lerp(gold,.025*posmod(row+k,4))
			var first:=b.points.size()
			for j in range(4):
				var v:=j/3.
				var height:=y+.045*v
				for i in range(4):
					var u:=i/3.
					var x:=lerpf(left,right,u)
					var rolled:=.0038*sin(PI*u)+.0022*(1.-v)
					var p:=Vector3(x,height,_front(x,height)+rolled)
					var normal:=Vector3(x*1.9,.14,1.).normalized()
					b.vert(p,normal,Vector2(u,v),c,b.METAL)
			b.grid(first,3,3)
			for side:float in [-1.,1.]:
				var x:=flank+side*.0065
				var top:=Vector3(x,y+.036,_front(x,y+.036)+.004)
				var bottom:=top+Vector3(-side*.001,-.012,.002)
				b.rod(top,bottom,.0016,.0016,LEATHER.darkened(.04),b.HAIR,5)

func _cape(width:float) -> void:
	var start:=b.points.size()
	var rows:=9
	var cols:=30
	for j in range(rows+1):
		var t:=float(j)/rows
		for i in range(cols+1):
			var u:=float(i)/cols
			var a:=(u-.5)*PI*1.05
			var radius:=lerpf(width+.006,.32,t)
			var p:=Vector3(radius*sin(a)*(1.+.04*sin(a*9.)),1.435-t*(1.11 if court else .94)+t*t*.032*cos(a*6.),-cos(a)*(.122+.095*t+.019*cos(a*8.))-t*t*.09)
			var col:=lining if j>7 else dye.darkened(.12)
			b.vert(p,Vector3(sin(a),.05,-cos(a)).normalized(),Vector2(u,t),col,b.SILK)
	b.grid(start,cols,rows)
	b.smooth_grid_normals(start,cols,rows)
	for side:float in [-1.,1.]:
		b.ball(Vector3(side*(width-.023),1.40,.058),Vector3(.027,.021,.01),gold,b.METAL,12,6)

func _hand(wrist:Vector3,direction:Vector3,side:float,grip:bool) -> void:
	var palm:=wrist+direction*.05
	b.ball(palm,Vector3(.039,.054,.028),skin,b.SKIN,14,8)
	for finger in 4:
		var pos:=palm+Vector3((finger-1.5)*.014,-.032,.008)
		var middle:=pos+Vector3(side*.005,-.036,.009 if grip else .003)
		var tip:=middle+Vector3(0,-.007 if grip else -.017,.020 if grip else .005)
		b.rod(pos,middle,.0108,.009,skin,b.SKIN,8)
		b.rod(middle,tip,.009,.0065,skin,b.SKIN,8)
	b.rod(palm+Vector3(-side*.026,.015,0),palm+Vector3(-side*.05,-.018,.02),.014,.012,skin,b.SKIN,8)

func _sleeve(shoulder:Vector3,elbow:Vector3,wrist:Vector3,side:float) -> void:
	# A swept sleeve keeps the shoulder slope, elbow bend and broad cuff in
	# one continuous silhouette. Directional folds deepen near the bent arm.
	var centres:Array[Vector3]=[
		shoulder+Vector3(-side*.104,.040,.0),
		shoulder+Vector3(-side*.059,.006,0),
		shoulder+Vector3(-side*.019,-.018,.003),
		shoulder.lerp(elbow,.32),
		shoulder.lerp(elbow,.64),
		elbow,
		elbow.lerp(wrist,.30),
		elbow.lerp(wrist,.57),
		elbow.lerp(wrist,.84), wrist]
	var radii:Array=[.054,.083,.095,.098,.089,.082,.090,.099,.107,.102] if court else [.051,.067,.076,.083,.078,.073,.069,.062,.057,.051]
	var first:=b.points.size()
	var n:=12 if b.battlefield_lod else 32
	for j in centres.size():
		var axis:=(centres[mini(centres.size()-1,j+1)]-centres[maxi(0,j-1)]).normalized()
		var tu:=Vector3.BACK.cross(axis).normalized()
		var tv:=axis.cross(tu)
		for k in range(n+1):
			var a:=TAU*k/n
			var normal:=tu*cos(a)+tv*sin(a)
			var fold:=.06*cos(6.*a+j*.45)+.036*cos(3.*a-j*.63)
			var center:=centres[j]
			var p:Vector3=center+normal*float(radii[j])*(1.+fold)
			if court and j>4:p.y-=maxf(0.,-normal.y)*.039*sin((j-4)*PI/6.)
			var colour:=dye.darkened(.25) if j==8 else dye.darkened(.07*(1.-cos(6.*a+j*.45)))
			b.vert(p,normal,Vector2(float(k)/n,float(j)/(centres.size()-1)),colour,b.SILK)
	b.grid(first,n,centres.size()-1)
	b.smooth_grid_normals(first,n,centres.size()-1)

func _sleeves_and_gear(unit:String) -> void:
	for side:float in [-1.,1.]:
		var shoulder:=Vector3(side*(.216 if female else .25),1.383,-.003)
		var elbow:=Vector3(side*.303,1.12,.022)
		var wrist:=Vector3(side*.298,.949,.067)
		if side==1:
			wrist=Vector3(.36,1.11,.155) if not court else Vector3(.118,1.096,.169)
			if identifier=="shendu":
				wrist=Vector3(.242,1.045,.285)
		elif court:
			wrist=Vector3(-.09,1.067,.146)
		_sleeve(shoulder,elbow,wrist,side)
		if not court:
			var gauntlet:=elbow.lerp(wrist,.4)
			b.rod(gauntlet,wrist,.071,.055,LEATHER,b.HAIR,16)
			for fraction in [.5,.71,.90]:
				var p:=elbow.lerp(wrist,fraction)
				b.rod(p,p+(wrist-elbow).normalized()*.013,.065-(fraction-.5)*.022,.066-(fraction-.5)*.022,gold,b.METAL,16)
			FerryCaptain.shoulder_plates(b,shoulder,side,armour)
			if identifier=="shendu":
				b.rod(wrist,wrist+(wrist-elbow).normalized()*.06,.036,.031,skin,b.SKIN,14)
		else:
			var p:=elbow.lerp(wrist,.85)
			b.rod(p,wrist,.077,.078,lining,b.SILK,20)
		_hand(wrist,(wrist-elbow).normalized(),side,not court)
	if identifier=="shendu":
		FerryCaptain.bamboo_roll(b)
	elif court:
		if identifier=="zhugeliang" or seed_id%3==0:
			var h:=Vector3(.13,1.08,.2)
			b.rod(h,h+Vector3(.04,.27,0),.009,.006,LEATHER,b.WOOD)
			for k in range(9):
				var angle:=deg_to_rad(-53.+k*13.)
				var tip:=h+Vector3(sin(angle)*.22,.11+cos(angle)*.24,0)
				var centre:=h.lerp(tip,.53)
				b.rod(h,tip,.003,.001,gold,b.WOOD,6)
				b.quad(centre-Vector3.RIGHT*.023,h.lerp(tip,.70)-Vector3.RIGHT*.012,tip,h.lerp(tip,.55)+Vector3.RIGHT*.024,BONE,b.PAPER)
		else:
			b.rod(Vector3(-.13,1.075,.205),Vector3(.17,1.135,.21),.033,.033,BONE,b.PAPER,16)
			b.rod(Vector3(0,1.101,.21),Vector3(.022,1.108,.21),.034,.034,lining,b.SILK,16)
	elif unit=="archer":
		var hand:=Vector3(.35,1.083,.17)
		var tips:Array[Vector3]=[]
		for side:float in [-1.,1.]:
			var prev:=hand
			for k in range(1,11):
				var t:=k/10.
				var p:=hand+Vector3(-.22*t*t,.55*t*side,.09*t)
				b.rod(prev,p,.013-.007*t,.013-.008*t,LEATHER,b.WOOD,9)
				prev=p
			tips.append(prev)
		b.rod(tips[0],tips[1],.0016,.0016,BONE,b.SILK,5)
	else:
		var grip:=Vector3(.35,1.068,.177)
		var axis:=Vector3(.065,1.,-.031).normalized()
		var top:=grip+axis*(.93 if unit=="cavalry" else .67)
		b.rod(grip-axis*.97,top,.015,.014,LEATHER,b.WOOD,12)
		b.rod(top-axis*.051,top,.023,.021,gold,b.METAL,12)
		var h:=.25 if not identifier in ["guanyu","lvbu"] else .35
		var rad:=.044 if identifier!="guanyu" else .085
		var tip:=top+axis*h
		var wing:=top+Vector3(rad,.084,0)
		var heel:=top+Vector3(-rad*.61,.088,0)
		b.quad(top,heel,tip,top+Vector3(0,.10,.015),Color("#a4b4b1"),b.METAL)
		b.quad(top,top+Vector3(0,.10,.015),tip,wing,Color("#819796"),b.METAL)
		for q in range(7):
			var angle:=q*.80
			var a:=top+Vector3(.021*sin(angle),0,.021*cos(angle))
			b.rod(a,a+Vector3(.042+q*.004,-.124-q*.008,.025*sin(angle)),.006,.004,lining,b.SILK,7)

func _head() -> void:
	if identifier=="shendu":
		b.loft(Vector3.ZERO,[Vector4(1.429,.094,.075,-.012),Vector4(1.463,.076,.072,-.010),Vector4(1.486,.063,.064,-.009),Vector4(1.509,.060,.063,-.006),Vector4(1.531,.065,.064,-.003),Vector4(1.557,.071,.068,.004)],skin,b.SKIN)
	else:
		b.loft(Vector3.ZERO,[Vector4(1.455,.075,.069,-.005),Vector4(1.492,.061,.062,0),Vector4(1.537,.058,.060,.006),Vector4(1.559,.065,.064,.009)],skin,b.SKIN)
	var height:=.265 if not female else .251
	var y0:=1.503
	var w:=.095 if identifier=="shendu" else (.101 if not female else .093)
	var profile:=[.20,.57,.76,.88,.96,1.00,1.00,1.01,1.02,1.01,.99,.93,.79,.54,.17]
	if identifier=="shendu":
		profile=[.21,.51,.70,.83,.93,.97,.985,1.0,1.0,.98,.97,.93,.79,.54,.17]
	var sides:=32 if b.battlefield_lod else 96
	var bands:=20 if b.battlefield_lod else 60
	var first:=b.points.size()
	for row in range(bands+1):
		var v:=float(row)/bands
		var k:=v*(profile.size()-1)
		var broad:=lerpf(profile[int(k)],profile[mini(profile.size()-1,int(k)+1)],k-int(k))
		for i in range(sides+1):
			var a:=TAU*i/sides
			var c:=cos(a)
			var x:=sin(a)*broad
			var front:=maxf(0.,c)
			var depth:=.094*broad*(1.+.16*v)
			# Bridge, alae, orbital recess, brow, lips and chin affect the silhouette
			# and react to the same directional lights as the lamellar and cap.
			var nose:=.025*exp(-pow(x/.176,2)-pow((v-.409)/.104,2))+.012*exp(-pow(x/.145,2)-pow((v-.544)/.17,2))
			nose+=.009*exp(-pow((absf(x)-.17)/.092,2)-pow((v-.40)/.044,2))
			var cheek:=.013*exp(-pow((absf(x)-.46)/.21,2)-pow((v-.48)/.092,2))
			var eye:=-.006*exp(-pow((absf(x)-.38)/.20,2)-pow((v-.579)/.045,2))
			var brow:=.006*exp(-pow((absf(x)-.38)/.30,2)-pow((v-.662)/.052,2))
			var jaw:=.007*exp(-pow(x/.40,2)-pow((v-.25)/.060,2))+.015*exp(-pow(x/.34,2)-pow((v-.11)/.064,2))
			var depth_shift:=front*front*(nose+cheek+eye+brow+jaw)+.024*(1.-v)
			var p:=Vector3(x*w,y0+height*v,depth*c+depth_shift)
			var n:=Vector3(sin(a),v*.58-.27,c).normalized()
			var u:=clampf(.5+.50*x,.012,.988)
			var vv:=clampf(1.-v,.012,.988)
			var atlas_uv:=Vector2((cell%10+u)/10.,(floori(cell/10.)+vv)/8.)
			var face_uv:=Vector2(.5*u,vv) if identifier=="shendu" else atlas_uv
			b.vert(p,n,face_uv,skin,b.FACE,smoothstep(.07,.58,c))
	for j in range(1,bands):
		for i in range(sides+1):
			var idx:=first+j*(sides+1)+i
			var tangent:=b.points[first+j*(sides+1)+posmod(i+1,sides)]-b.points[first+j*(sides+1)+posmod(i-1,sides)]
			var rise:=b.points[idx+sides+1]-b.points[idx-sides-1]
			b.normals[idx]=b.normals[idx].lerp(tangent.cross(rise).normalized(),.38).normalized()
	b.grid(first,sides,bands)
	for side:float in [-1.,1.]:
		b.ball(Vector3(side*w*.96,1.641,-.001),Vector3(.021,.038,.020),skin,b.SKIN,16,10)
		b.ball(Vector3(side*w*1.10,1.645,.005),Vector3(.006,.024,.013),skin.darkened(.20),b.SKIN,12,8)

func _beard() -> void:
	var long_beard:=identifier in ["guanyu","huangzhong","zhangjiao","huatuo","simayi"]
	var length:=.190 if long_beard else .054+float(seed_id%5)*.008
	var tint:=hair.lerp(Color("#767271"),.27) if elder else hair
	# The beard grows from the mandibular contour and meets the moustache baked
	# in the face albedo. A continuous shell avoids a fringe of visible cones.
	var first:=b.points.size()
	var rows:=12
	var cols:=38
	for j in range(rows+1):
		var t:=float(j)/rows
		for i in range(cols+1):
			var u:=float(i)/cols
			var a:=(u-.5)*2.67
			var front:=cos(a)
			var baseline:=1.531+.05*absf(sin(a))
			var len_local:=length*(.50+.5*front)
			var x:=.092*sin(a)*(1.-.76*pow(t,.92))
			var z:=(.070*front+.022)+t*(.014-.024*front)+.002*sin(i*2.3+t)
			var y:=baseline-t*len_local-t*.006*cos(a*7.)
			var dark:=tint.darkened(.26+.082*sin(i*2.27))
			b.vert(Vector3(x,y,z),Vector3(sin(a),-.18-t*.23,front).normalized(),Vector2(u,t),dark,b.HAIR_FIBRE)
	b.grid(first,cols,rows)

func _headwear() -> void:
	var y:=1.50
	var scale_x:=.96 if female else 1.
	# Scalp fringe is higher in front, flowing down the nape behind the ears.
	var start:=b.points.size()
	for j in range(9):
		var v:=j/8.
		for i in range(41):
			var a:=TAU*i/40.
			var cut:=.52+.23*cos(a)
			var f:=lerpf(cut,1.,v)
			var rad:=sqrt(maxf(.001,1.-pow((f-.56)/.46,2)))
			var p:=Vector3(.109*scale_x*rad*sin(a),y+.270*f,.112*rad*cos(a)-.001)
			b.vert(p,Vector3(sin(a),v*.74,cos(a)).normalized(),Vector2(i/40.,v),hair,b.HAIR_FIBRE)
	b.grid(start,40,8)
	if court:
		b.ball(Vector3(0,1.774,-.044),Vector3(.056,.060,.053),hair,b.HAIR)
		if female:
			for side:float in [-1.,1.]:
				b.ball(Vector3(side*.067,1.76,-.045),Vector3(.038,.048,.040),hair,b.HAIR)
				b.rod(Vector3(side*.016,1.783,-.025),Vector3(side*.120,1.81,-.03),.004,.004,gold,b.METAL)
				b.ball(Vector3(side*.12,1.809,-.03),Vector3(.009,.009,.009),gold,b.METAL,10,6)
				for k in 3:
					b.rod(Vector3(side*(.11+.006*k),1.8,-.03),Vector3(side*(.11+.006*k),1.742-.008*k,-.03),.002,.002,gold,b.METAL,6)
		else:
			var tall:=.065+float(seed_id%6)*.010
			b.loft(Vector3.ZERO,[Vector4(1.699,.108,.110,-.005),Vector4(1.728,.109,.104,-.003),Vector4(1.76,.083,.085,-.014),Vector4(1.76+tall,.057,.062,-.036),Vector4(1.775+tall,.051,.055,-.034)],INK,b.LACQUER)
			_band(1.711,.110,.109,.010,gold,b.SILK,-.005)
			for k in range(-1,2):
				b.rod(Vector3(.022*k,1.744,.085),Vector3(.023*k,1.756+tall,.033),.003,.0025,gold,b.METAL,6)
			b.rod(Vector3(-.122,1.737,-.044),Vector3(.119,1.753,-.044),.005,.004,gold,b.METAL,8)
	else:
		b.loft(Vector3.ZERO,[Vector4(1.677,.113,.111,-.003),Vector4(1.695,.115,.115,-.003),Vector4(1.731,.109,.110,-.003),Vector4(1.767,.085,.091,-.007),Vector4(1.797,.043,.058,-.013),Vector4(1.81,.016,.023,-.015)],armour.darkened(.03),b.METAL,0.,40)
		_band(1.685,.116,.116,.010,gold,b.METAL,-.003)
		for s:float in [-1.,1.]:
			b.quad(Vector3(s*.11,1.694,.041),Vector3(s*.114,1.691,-.065),Vector3(s*.108,1.561,-.054),Vector3(s*.101,1.585,.040),armour,b.ARMOUR)
			b.rod(Vector3(s*.095,1.708,.058),Vector3(s*.017,1.795,-.005),.0038,.004,gold,b.METAL,7)
		b.ball(Vector3(0,1.807,-.014),Vector3(.022,.023,.022),gold,b.METAL)
		var horns:=2 if identifier=="lvbu" else 1
		for k in horns:
			var side:=(-1. if k==0 else 1.) if horns==2 else float(seed_id%3-1)*.30
			var base:=Vector3(0,1.811,-.014)
			for i in range(1,10):
				var t:=i/9.
				var p:=Vector3(side*(.08*t+.14*t*t),1.811+.21*sin(t*PI*.78)-.04*t*t,-.014-.19*t*t)
				b.rod(base,p,.014*(1.-t)+.005,.015*(1.-t)+.002,lining.lightened(.14),b.SILK,7)
				base=p
