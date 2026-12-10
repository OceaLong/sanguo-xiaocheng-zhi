extends RefCounted
const Sculpt=preload("res://atelier_mesh.gd")
const RED=Color("#684036")
const BEAM=Color("#534239")
const OAK=Color("#806346")
const PALE=Color("#b6aa8e")
const GOLD=Color("#ad8c53")
const STONE=Color("#858177")
const VERDIGRIS=Color("#536c65")
const TILE=Color("#48585b")
const NAVY=Color("#394b50")
var b:=Sculpt.new()
var land:=Sculpt.new()
var trees:Array[Transform3D]=[]
var hills:=FastNoiseLite.new()
const Grove=preload("res://grove.gd")

func finish(material:Material) -> ArrayMesh:
	var scene:=b.finish(material)
	if not land.indices.is_empty():
		var meadow:=ShaderMaterial.new()
		meadow.shader=preload("res://field_earth.gdshader")
		meadow.set_shader_parameter("meadow",preload("res://art/meadow.webp"))
		var mesh:=land.finish(meadow)
		scene.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,mesh.surface_get_arrays(0))
		scene.surface_set_material(scene.get_surface_count()-1,meadow)
	if not trees.is_empty():
		var batched:=SurfaceTool.new()
		batched.begin(Mesh.PRIMITIVE_TRIANGLES)
		var grove:=Grove.new().make(103)
		for placed in trees:
			batched.append_from(grove,0,placed)
		batched.set_material(grove.surface_get_material(0))
		batched.commit(scene)
	return scene

func drum(p:Vector3,sz:float) -> void:
	b.loft(p,[Vector4(0,.24*sz,.24*sz,0),Vector4(.07*sz,.29*sz,.29*sz,0),Vector4(.42*sz,.31*sz,.31*sz,0),Vector4(.51*sz,.25*sz,.25*sz,0)],RED,b.LACQUER)
	b.rod(p+Vector3.UP*.507*sz,p+Vector3.UP*.525*sz,.25*sz,.248*sz,PALE,b.PAPER,30)
	b.ball(p+Vector3.UP*.517*sz,Vector3(.247,.012,.247)*sz,PALE,b.PAPER)
	for j in range(20):
		var a:=TAU*j/20.
		var d:=Vector3(sin(a),0,cos(a))
		b.ball(p+d*.265*sz+Vector3.UP*.476*sz,Vector3.ONE*.012*sz,GOLD,b.METAL,8,4)

func _lamp(p:Vector3) -> void:
	b.rod(p,p+Vector3.UP*.42,.008,.008,BEAM,b.WOOD,6)
	b.loft(p,[Vector4(-.37,.116,.116,0),Vector4(-.33,.147,.147,0),Vector4(-.04,.153,.153,0),Vector4(0,.111,.111,0)],Color("#c2a67e"),b.PAPER,0.,8)
	for a in range(8):
		var dir:=Vector3(sin(TAU*a/8.),0,cos(TAU*a/8.))
		b.rod(p+dir*.148+Vector3.DOWN*.328,p+dir*.153+Vector3.DOWN*.041,.009,.009,RED,b.WOOD,6)
	b.rod(p+Vector3.DOWN*.347,p+Vector3.DOWN*.33,.15,.15,BEAM,b.WOOD,8)
	b.rod(p+Vector3.DOWN*.039,p+Vector3.DOWN*.021,.152,.151,BEAM,b.WOOD,8)
	b.rod(p+Vector3.DOWN*.37,p+Vector3.DOWN*.476,.004,.013,RED,b.SILK,7)

func _jar(p:Vector3,size:float,tint:Color) -> void:
	b.loft(p,[Vector4(0,.145*size,.145*size,0),Vector4(.05*size,.185*size,.185*size,0),Vector4(.23*size,.232*size,.232*size,0),Vector4(.37*size,.18*size,.18*size,0),Vector4(.42*size,.114*size,.114*size,0),Vector4(.45*size,.117*size,.117*size,0)],tint,b.LACQUER)
	b.rod(p+Vector3.UP*.45*size,p+Vector3.UP*.465*size,.122*size,.122*size,GOLD.darkened(.28),b.METAL,20)

func _table(p:Vector3,width:float=.95) -> void:
	b.box(p+Vector3.UP*.49,Vector3(width,.075,.62),BEAM,b.WOOD)
	b.box(p+Vector3.UP*.531,Vector3(width+.025,.025,.635),OAK,b.WOOD)
	b.box(p+Vector3(0,.517,.321),Vector3(width+.015,.018,.016),GOLD.darkened(.42),b.METAL)
	for x:float in [-1.,1.]:
		b.box(p+Vector3(x*(width*.5-.024),.507,0),Vector3(.018,.036,.61),BEAM,b.WOOD)
	b.box(p+Vector3(0,.368,.262),Vector3(width-.095,.15,.035),RED.darkened(.11),b.WOOD)
	for i in 7:
		var x:=(float(i)/6.-.5)*(width-.18)
		b.ball(p+Vector3(x,.373,.283),Vector3(.015,.015,.006),GOLD.darkened(.30),b.METAL,7,4)
	for x:float in [-1.,1.]:
		for z:float in [-1.,1.]:
			var local:=p+Vector3(x*(width*.5-.067),0,z*.242)
			b.box(local+Vector3.UP*.232,Vector3(.067,.46,.067),RED,b.WOOD)
			b.box(local+Vector3.UP*.055,Vector3(.087,.022,.087),GOLD,b.METAL)

func _books(p:Vector3,n:int) -> void:
	for i in n:
		var h:=p+Vector3(0,.026+i*.052,0)
		b.box(h,Vector3(.295,.041,.219),PALE,b.PAPER)
		b.box(h+Vector3.UP*.025,Vector3(.31,.009,.23),NAVY if i%2==0 else RED,b.SILK)
		b.box(h+Vector3(-.116,.031,0),Vector3(.015,.006,.234),GOLD,b.SILK)

func _scroll(p:Vector3,sideways:bool=true) -> void:
	var d:=Vector3.RIGHT if sideways else Vector3.BACK
	b.rod(p-d*.17,p+d*.17,.05,.05,PALE,b.PAPER,16)
	b.rod(p-d*.03,p+d*.02,.052,.052,RED,b.SILK,16)
	b.rod(p-d*.19,p-d*.172,.019,.021,BEAM,b.WOOD,12)
	b.rod(p+d*.171,p+d*.19,.020,.018,BEAM,b.WOOD,12)

func _shelf(p:Vector3) -> void:
	for x:float in [-.72,.72]:
		b.box(p+Vector3(x,1.08,0),Vector3(.12,2.16,.42),RED,b.WOOD)
	for j in 5:
		var y:=.16+j*.44
		b.box(p+Vector3(0,y,0),Vector3(1.48,.065,.47),BEAM,b.WOOD)
		_books(p+Vector3(-.41,y+.032,0),2+j%3)
		for i in 3:
			_scroll(p+Vector3(.18+i*.13,y+.075,.006),false)

func _bamboo(p:Vector3) -> void:
	_jar(p,.85,VERDIGRIS)
	for i in 9:
		var a:=i*2.399
		var tip:=p+Vector3(cos(a)*.28,1.23+.28*sin(i*6.87),sin(a)*.21)
		var root:=p+Vector3.UP*.31
		b.rod(root,tip,.010,.006,Color("#757653"),b.WOOD,8)
		for j in range(3):
			var q:=root.lerp(tip,.53+j*.15)
			var blade:=q+Vector3(cos(a+j)*.16,.23,sin(a+j)*.13)
			var col:=Color("#6b744d") if (i+j)%2==0 else Color("#53634e")
			b.quad(q,q.lerp(blade,.43)+Vector3.RIGHT*.025,blade,q.lerp(blade,.58)-Vector3.RIGHT*.018,col,b.SILK)

func _banner(p:Vector3,width:float,height:float,tint:Color) -> void:
	var first:=b.points.size()
	for j in range(13):
		for i in range(13):
			var u:=i/12.
			var v:=j/12.
			var z:=.026*sin(u*TAU*2.+v*.7)+.017*sin(v*3.)
			var y:=-height*v-.07*pow(v,6)*(1.-absf(u-.50)*2.)
			var color:=GOLD.darkened(.11) if i in [1,11] or j==11 else tint
			b.vert(p+Vector3((u-.50)*width,y,z),Vector3(0,.015,1),Vector2(u,v),color,b.SILK)
	b.grid(first,12,12)
	b.rod(p+Vector3(-width*.61,.015,0),p+Vector3(width*.61,.015,0),.024,.024,GOLD,b.METAL,12)

func _drapery(p:Vector3,width:float,height:float,reverse:bool) -> void:
	var first:=b.points.size()
	var columns:=32
	var rows:=15
	for row in range(rows+1):
		var v:=float(row)/rows
		for col in range(columns+1):
			var u:=float(col)/columns
			var pinch:=.54+.46*smoothstep(.48,1.,absf(v-.52)*2.)
			var x:=width*u*pinch
			if reverse:x=-x
			var fold:=sin(u*TAU*7.+v*.4)
			var y:=-height*v-.041*sin(PI*u)*sin(PI*v)
			var z:=.045*fold+.025*sin(v*PI)*cos(u*12.)
			var tint:=RED.darkened(.13+.09*(1.-fold))
			if u<.035 or u>.96 or v>.975:tint=GOLD.darkened(.32)
			b.vert(p+Vector3(x,y,z),Vector3(.10*cos(u*TAU*7.),.05,1.).normalized(),Vector2(u*width,v*height),tint,b.SILK)
	b.grid(first,columns,rows)
	var tied:=p+Vector3(width*.31*(-1. if reverse else 1.),-height*.52,.055)
	b.rod(tied+Vector3(-.12,.015,0),tied+Vector3(.12,-.013,0),.012,.012,GOLD,b.SILK,8)
	for side:float in [-1.,1.]:
		var end:=tied+Vector3(side*.12,-.24,.034)
		b.rod(tied,end,.004,.006,GOLD,b.SILK,7)
		b.rod(end,end+Vector3.DOWN*.09,.014,.005,RED,b.SILK,8)

func _joinery() -> void:
	for x:float in [-3.2,-1.95,1.2,3.5]:
		for z:float in [-3.25,-1.51]:
			for side:float in [-1.,1.]:
				b.rod(Vector3(x+side*.075,2.65,z),Vector3(x+side*.34,2.94,z),.035,.052,BEAM,b.WOOD,8)
				b.box(Vector3(x+side*.27,2.91,z+.015),Vector3(.27,.045,.24),GOLD.darkened(.48),b.WOOD)
	# Moulded skirting and a fine bronze line ground the lattice screens.
	for x:float in [-2.25,2.7]:
		b.box(Vector3(x,.075,-3.19),Vector3(2.7,.15,.12),BEAM,b.WOOD)
		b.box(Vector3(x,.148,-3.115),Vector3(2.74,.024,.025),GOLD.darkened(.28),b.METAL)
	_drapery(Vector3(-1.88,2.77,-2.88),.48,2.39,false)
	_drapery(Vector3(1.15,2.77,-2.88),.48,2.39,true)

func _hall() -> void:
	b.box(Vector3(0,-.13,-.45),Vector3(12,.22,8),STONE,b.STONE)
	for i in range(-11,13):
		var x:float=i*.30
		for j in range(6):
			var z:=-3.3+j*1.13+(i%2)*.15
			b.box(Vector3(x,-.022,z),Vector3(.297,.037,1.125),OAK.darkened(.18+float(posmod(7*i+j,6))*.025),b.WOOD)
	for x:float in [-3.2,-1.95,1.2,3.5,6.2]:
		for z:float in [-3.25,-1.51]:
			b.rod(Vector3(x,-.005,z),Vector3(x,.12,z),.155,.135,STONE,b.STONE,12)
			b.rod(Vector3(x,.12,z),Vector3(x,3.05,z),.102,.088,RED,b.WOOD,20)
			b.rod(Vector3(x,.12,z),Vector3(x,.15,z),.112,.113,GOLD,b.METAL,16)
			b.box(Vector3(x,2.70,z),Vector3(.38,.11,.18),BEAM,b.WOOD)
			b.box(Vector3(x,2.83,z),Vector3(.55,.13,.24),RED,b.WOOD)
			b.box(Vector3(x,2.94,z),Vector3(.81,.13,.32),BEAM,b.WOOD)
	for z:float in [-3.25,-1.51]:
		b.box(Vector3(1.25,3.04,z),Vector3(11,.19,.26),RED,b.WOOD)
	for k in 19:
		b.box(Vector3(-4.+k*.58,3.18,-2.32),Vector3(.095,.18,2.81),BEAM,b.WOOD)
	# Small timber lattice panels alternate with open bays.
	for ix in [-3,-2,1,2,3,4,5]:
		var x:float=ix*.90
		b.box(Vector3(x,.70,-3.35),Vector3(.89,1.39,.12),PALE.darkened(.08),b.PAPER)
		b.box(Vector3(x,1.92,-3.38),Vector3(.89,1.43,.08),PALE,b.PAPER)
		for j in 7:
			b.box(Vector3(x-.45+j*.15,1.94,-3.30),Vector3(.022,1.48,.045),BEAM,b.WOOD)
		for j in 6:
			b.box(Vector3(x,1.21+j*.285,-3.28),Vector3(.89,.026,.045),BEAM,b.WOOD)
		b.box(Vector3(x,1.20,-3.25),Vector3(.92,.065,.07),RED,b.WOOD)
	for x:float in [-2.48,.67,3.28]:
		_lamp(Vector3(x,2.59,-2.54))
	_bamboo(Vector3(-1.65,0,-1.68))
	_bamboo(Vector3(2.96,0,-.57))
	_joinery()

func _courtyard() -> void:
	# The open central bay looks across a paved garden into the next range of roofs.
	b.box(Vector3(0,-.107,-6.04),Vector3(11,.12,5.9),STONE.darkened(.17),b.STONE)
	b.box(Vector3(0,.54,-6.82),Vector3(10.8,1.18,.19),Color("#8c8b7c"),b.PAPER)
	b.box(Vector3(0,1.145,-6.82),Vector3(10.9,.09,.40),TILE,b.STONE)
	for i in 14:
		var x:=-5.3+i*.82
		b.box(Vector3(x,.52,-6.70),Vector3(.10,1.2,.14),STONE.darkened(.16),b.STONE)
	for i in 7:
		var x:=-4.2+i*1.26
		b.rod(Vector3(x,.24,-9.5),Vector3(x,2.24,-9.5),.07,.065,BEAM,b.WOOD,12)
	b.box(Vector3(0,2.24,-9.5),Vector3(8.4,.16,.25),BEAM,b.WOOD)
	var roof:=TILE.darkened(.25)
	b.quad(Vector3(-4.6,2.28,-8.87),Vector3(4.6,2.28,-8.87),Vector3(4.23,3.04,-10.52),Vector3(-4.23,3.04,-10.52),roof,b.STONE)
	b.rod(Vector3(-4.37,3.03,-10.52),Vector3(4.37,3.03,-10.52),.072,.072,roof,b.STONE,12)
	for i in 47:
		var x:=-4.46+i*.19
		b.rod(Vector3(x,2.30,-8.91),Vector3(x*.93,3.049,-10.52),.019,.016,TILE.lightened(.04),b.STONE,7)
	# Courtyard slabs keep their joints visible below the garden canopy.
	for ix in range(-5,6):
		for iz in 4:
			var cx:=ix*.72+.36*float(iz%2)
			var cz:=-3.78-iz*.73
			b.box(Vector3(cx,-.025,cz),Vector3(.708,.036,.715),STONE.darkened(.04+.025*float(posmod(ix+iz,3))),b.STONE)
	for placement in [Vector4(-1.48,-5.28,1.96,.34),Vector4(.43,-6.18,2.12,2.37),Vector4(2.56,-5.45,1.67,1.04),Vector4(-4.23,-6.0,1.49,3.61)]:
		trees.append(Transform3D(Basis(Vector3.UP,placement.w).scaled(Vector3.ONE*placement.z),Vector3(placement.x,-.05,placement.y)))

func _ink_chart() -> void:
	var origin:=Vector3(-.37,.551,-.05)
	b.box(origin+Vector3(.43,0,.22),Vector3(.89,.009,.46),PALE.darkened(.07),b.PAPER)
	var nodes:=[Vector2(.08,.16),Vector2(.18,.22),Vector2(.26,.20),Vector2(.36,.27),Vector2(.49,.26),Vector2(.61,.33),Vector2(.71,.32),Vector2(.81,.38)]
	for i in range(nodes.size()-1):
		var a:Vector2=nodes[i]
		var z:Vector2=nodes[i+1]
		var offset:=(z-a).orthogonal().normalized()*.006
		b.quad(origin+Vector3(a.x,.007,a.y),origin+Vector3(z.x,.007,z.y),origin+Vector3(z.x+offset.x,.007,z.y+offset.y),origin+Vector3(a.x+offset.x,.007,a.y+offset.y),Color("#5d6c68"),b.PAPER)
		if i%2==1:
			var marker:=origin+Vector3(a.x,.013,a.y-.027)
			b.box(marker,Vector3(.029,.017,.025),RED,b.LACQUER)
	for i in 15:
		var x:=.055+i*.04
		var z:=.095+.037*sin(i*.59)
		var width:=.024+.013*sin(i*1.62)
		var h:=.018+.02*absf(cos(i*.73))
		var ink:=Color("#8a846f")
		b.rod(origin+Vector3(x,.008,z),origin+Vector3(x+width,.008,z-h),.002,.0015,ink,b.PAPER,4)
		b.rod(origin+Vector3(x+width,.008,z-h),origin+Vector3(x+width*1.60,.008,z+.002),.0015,.002,ink,b.PAPER,4)
	b.box(origin+Vector3(.75,.013,.096),Vector3(.091,.018,.065),INK(),b.STONE)
	b.rod(origin+Vector3(.50,.018,.06),origin+Vector3(.77,.018,.137),.004,.005,OAK,b.WOOD,6)

func interior(kind:String) -> void:
	_hall()
	_courtyard()
	if kind in ["archive","tactics","stores"]:
		_shelf(Vector3(-1.53,0,-2.12))
		_shelf(Vector3(.87,0,-2.31))
	else:
		_banner(Vector3(-.66,2.65,-2.78),.66,1.77,RED if kind=="recruit" else NAVY)
		_banner(Vector3(1.74,2.60,-2.78),.48,1.65,lining_for(kind))
	if kind in ["archive","duties","tactics","stores"]:
		_table(Vector3(0,0,.16),1.62)
		if kind=="stores":
			for i in 5:
				_jar(Vector3(-.46+i*.21,.55,.16+sin(i)*.05),.52 if i%2==0 else .35,VERDIGRIS if i%2==0 else RED)
			for i in 3:
				var c:=Vector3(.52,.578+i*.053,.26)
				b.box(c,Vector3(.28,.05,.16),GOLD.darkened(.16),b.METAL)
		elif kind=="tactics":
			var board:=Vector3(-.12,.555,.17)
			b.box(board,Vector3(.85,.035,.50),OAK.darkened(.22),b.WOOD)
			for i in 12:
				b.box(board+Vector3(-.38+i*.069,.021,0),Vector3(.004,.005,.442),BEAM,b.LACQUER)
			for j in 8:
				b.box(board+Vector3(0,.022,-.216+j*.062),Vector3(.76,.005,.004),BEAM,b.LACQUER)
			for i in 16:
				var p:=board+Vector3(-.38+posmod(i*7,12)*.069,.031,-.216+posmod(i*3,8)*.062)
				b.ball(p,Vector3(.021,.011,.021),INK() if i%2==0 else PALE,b.STONE,9,5)
			_books(Vector3(.56,.55,.13),2)
		else:
			_ink_chart()
			_scroll(Vector3(-.56,.588,.14),false)
			_books(Vector3(.59,.55,.19),2)
			_jar(Vector3(-.39,.55,-.02),.39,NAVY)
	else:
		_table(Vector3(1.1,0,-1.32))
		_books(Vector3(1.10,.55,-1.32),3)
		drum(Vector3(-1.13,.0,-1.27),.93)
		# Woven rectangular floor covering & hem, visible under the head of household.
		b.box(Vector3(0,.003,-.16),Vector3(1.73,.018,2.7),lining_for(kind).darkened(.25),b.SILK)
		for x:float in [-.81,.81]:
			b.box(Vector3(x,.015,-.16),Vector3(.014,.006,2.55),GOLD,b.SILK)

func INK() -> Color:
	return Color("#35373a")

func lining_for(kind:String) -> Color:
	return Color("#6c3932") if kind in ["recruit","duties"] else Color("#414e50")

# Terrain is continuous from the fighting ground up the sides and back of the valley.
func _elevation(x:float,z:float) -> float:
	var rim:=smoothstep(3.8,16.,maxf(-z,absf(x)*.73))
	var shelf:=.45+maxf(0.,hills.get_noise_2d(x*.76,z*.76)+.26)*3.9
	var summit:=2.6*exp(-pow((x-3.4)/3.6,2.)-pow((z+14.)/4.8,2.))
	summit+=3.3*exp(-pow((x-12.8)/4.4,2.)-pow((z+17.7)/3.9,2.))
	var rough:=hills.get_noise_2d(x*3.,z*3.)
	return -.14+rim*(shelf+summit+.22*rough)+.036*rough

func _place_tree(x:float,z:float,height:float,angle:float) -> void:
	var tr:=Transform3D(Basis(Vector3.UP,angle).scaled(Vector3.ONE*height),Vector3(x,_elevation(x,z),z))
	trees.append(tr)

func _roadside(p:Vector3,rng:RandomNumberGenerator) -> void:
	for i in range(9):
		var root:=p+Vector3(rng.randf_range(-.08,.08),0,rng.randf_range(-.07,.07))
		var h:=rng.randf_range(.024,.093)
		var blade:=Vector3(rng.randf_range(-.014,.014),h,rng.randf_range(-.015,.015))
		var width:=Vector3(cos(i*1.8),0,sin(i*1.8))*.004
		var first:=b.vert(root-width,Vector3.UP,Vector2.ZERO,Color("#4f5933"),b.PAPER)
		b.vert(root+width,Vector3.UP,Vector2.RIGHT,Color("#59643a"),b.PAPER)
		b.vert(root+blade,Vector3.UP,Vector2.UP,Color("#9a985f"),b.PAPER)
		b.triangle(first,first+1,first+2)

func exterior(city:bool) -> void:
	hills.seed=108
	hills.frequency=.18
	hills.fractal_octaves=4
	var horizontal:=108
	var vertical:=83
	for iz in range(vertical+1):
		for ix in range(horizontal+1):
			var x:=-21.+ix*.40
			var z:=8.37-iz*.39
			var y:=_elevation(x,z)
			var slope:=Vector3(_elevation(x-.09,z)-_elevation(x+.09,z),.18,_elevation(x,z-.09)-_elevation(x,z+.09)).normalized()
			var shades:=.71+.17*hills.get_noise_2d(x*.56,z*.56)
			var color:=Color(shades+.12,shades+.12,shades+.05).lerp(Color("#727878"),clampf((.84-slope.y)*2.2,0,.75))
			land.vert(Vector3(x,y,z),slope,Vector2(x,z),color,land.STONE)
	land.grid(0,horizontal,vertical)
	var rng:=RandomNumberGenerator.new()
	rng.seed=6139
	# Broad gaps between groves keep the roads and deployment area readable.
	for i in range(15):
		var cx:=rng.randf_range(-12.,17.)
		var cz:=rng.randf_range(-13.,-3.6)
		for j in range(4):
			var x:=cx+rng.randf_range(-1.4,1.4)
			var z:=cz+rng.randf_range(-.9,.9)
			if absf(x-.6*sin(z*.5))>1.:
				_place_tree(x,z,rng.randf_range(.63,1.40),rng.randf_range(-PI,PI))
	for i in range(75):
		var x:=rng.randf_range(-5.6,8.5)
		var z:=rng.randf_range(-6.,3.8)
		if absf(x-.6*sin(z*.5))>1.3:
			_roadside(Vector3(x,_elevation(x,z),z),rng)
	if not city:
		for side:float in [-1.,1.]:
			for i in 3:
				var p:=Vector3(side*(2.5+i*.46),0,-2.2-i*.48)
				p.y=_elevation(p.x,p.z)
				b.rod(p,p+Vector3.UP*.91,.016,.01,OAK,b.WOOD)
				_banner(p+Vector3(.09,.86,0),.27,.42,NAVY if side<0 else RED)
