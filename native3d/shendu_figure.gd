extends RefCounted

const Sculpt = preload("res://atelier_mesh.gd")
const FACE = preload("res://art/atelier/shendu-face.webp")
const SKIN = Color("#c2967d")


static func _hair_surface(angle: float, height: float) -> Vector3:
	# Cranial shell follows the portrait's high forehead and close-cut temples.
	var radius := sqrt(maxf(0.0, 1.0 - pow((height - .56) / .48, 2.0)))
	return Vector3(.100 * sin(angle) * radius, 1.503 + .265 * height,
		.108 * cos(angle) * radius + .004 * (1.0 - height))


static func _hairline(angle: float) -> float:
	return .54 + .21 * cos(angle) + .009 * sin(5.0 * angle) + .003 * sin(11.0 * angle)


static func folded_collar(mesh:Sculpt, lining:Color, cloth:Color, bronze:Color) -> void:
	var first:=mesh.points.size()
	var sides:=64
	for row in range(5):
		var t:=row/4.
		for i in range(sides+1):
			var a:=TAU*i/sides
			var front:=maxf(0.,cos(a))
			var radius:=lerpf(.110,.077,t)
			var top:=1.511-.037*front*front
			var y:=lerpf(1.423,top,t)
			var p:=Vector3(radius*sin(a),y,radius*.87*cos(a))
			var tint:=lining.lerp(cloth,.18+.17*t)
			mesh.vert(p,Vector3(sin(a),.20,cos(a)).normalized(),Vector2(i/float(sides),t),tint,mesh.SILK)
	mesh.grid(first,sides,4)
	# A stitched facing follows the opening without exposing a hard neck seam.
	for side:float in [-1.,1.]:
		var previous:=Vector3(side*.072,1.506,.020)
		for i in range(1,13):
			var t:=i/12.
			var next:=Vector3(side*.072*(1.-t),1.506-.091*t,.020+.094*t)
			mesh.rod(previous,next,.0031,.0031,bronze.darkened(.31),mesh.SILK,7)
			previous=next


static func hair_and_mantle(mesh: Sculpt, pigment: Color, cloth: Color, bronze: Color) -> void:
	# The tips grow out of the scalp mesh. Displaced ridges change direction at
	# the part, giving short locks a continuous silhouette up to the crown.
	var sides := 48 if mesh.battlefield_lod else 160
	var bands := 10 if mesh.battlefield_lod else 28
	var first := mesh.points.size()
	for row in range(bands + 1):
		var t := float(row) / bands
		for i in range(sides + 1):
			var a := TAU * i / sides
			var front := smoothstep(-.55, .65, cos(a))
			var sweep := a + .085 * sin(a * 4.0) + .021 * cos(a * 11.0)
			var tip := pow(.5 + .5 * cos(sweep * 37.0), 3.1)
			var cut := _hairline(a) - front * .010 * tip
			var v := lerpf(cut, 1.039, t)
			var normal := Vector3(sin(a), t * 1.8, cos(a)).normalized()
			var flow := sweep + .24 * t + .09 * sin(PI * t + a * 2.0)
			var ridge := pow(.5 + .5 * cos(37.0 * flow), 1.6)
			var fullness := .004 + front * .009 * sin(PI * t)
			var wave := (.0017 * ridge + .0028 * sin(9.0 * flow)) * sqrt(1.-t)
			var point := _hair_surface(a, v) + normal * (fullness + wave)
			point.y += .008 * sin(PI*t) * sin(a * 3.0 + 4.0 * t)
			var grain := pigment.lerp(Color("#49423c"),(.06 + .15 * ridge) * (1.-t))
			var tilt := Vector3(cos(a),0.,-sin(a)) * (.15*sin(23.0*flow)*(1.-t))
			var hair_uv:=Vector2(.75+.25*clampf(point.x/.125,-.985,.985),clampf((1.81-point.y)/.16,.01,.985))
			mesh.vert(point,(normal+tilt).normalized(),hair_uv,grain,mesh.FACE,smoothstep(-.5,.5,cos(a)))
	mesh.grid(first, sides, bands)
	# Fine, curved clumps break the silhouette of the close-cropped shell.
	for lock in range(0 if mesh.battlefield_lod else 38):
		var angle:=TAU*lock/38.
		var front:=smoothstep(-.4,.75,cos(angle))
		var end:=_hairline(angle)+.012*sin(lock*2.3)
		var start:=minf(.995,end+.11+.05*sin(lock*1.9))
		var first_lock:=mesh.points.size()
		for row in range(8):
			var t:=row/7.
			var a:=angle+.13*(1.-t)+.025*sin(lock*1.41)*sin(PI*t)
			var v:=lerpf(start,end,t)
			var center:=_hair_surface(a,v)
			var radial:=Vector3(sin(a),.4,cos(a)).normalized()
			center+=radial*(.002+.003*sin(PI*t))
			center.y+=.003*sin(PI*t)*(1.+front)
			var across:=Vector3(cos(a),0.,-sin(a))
			var width:=.0028*pow(1.-t,.8)+.00008
			for col in range(3):
				var u:=col/2.
				var point:=center+across*(u-.5)*2.*width+radial*.0018*sin(PI*u)
				var hair_uv:=Vector2(.75+.25*clampf(point.x/.125,-.985,.985),clampf((1.81-point.y)/.16,.01,.985))
				mesh.vert(point,(radial+across*(u-.5)*.45).normalized(),hair_uv,pigment,mesh.FACE,smoothstep(-.5,.5,cos(a)))
		mesh.grid(first_lock,2,7)
	# A wrap from the left clavicle, across the upper arm and around the back.
	var cols := 34
	var rows := 17
	first = mesh.points.size()
	for row in range(rows + 1):
		var t := float(row) / rows
		for col in range(cols + 1):
			var u := float(col) / cols
			var a := lerpf(-1.35, 1.64, u)
			var over_arm := smoothstep(.56, 1.0, u)
			var folds := cos(a * 11.0 + .68 * t)
			var span := lerpf(.158, .356, t) + .015 * sin(PI * t)
			var x := span * sin(a) + over_arm * t * t * .086
			var y := 1.456 - .036 * absf(sin(a)) - t * (.79 + .15 * sin(PI * u))
			var z := -cos(a) * (.105 + .092 * t + .013 * folds) - .085 * t * t
			var normal := Vector3(sin(a), .12, -cos(a)).normalized()
			var point := Vector3(x, y + .015 * folds * t * t, z) + normal * .009 * folds
			var shade := cloth.darkened(.05 + .04 * (1.0 - folds))
			mesh.vert(point, normal, Vector2(u, t), shade, mesh.SILK)
	mesh.grid(first, cols, rows)
	mesh.smooth_grid_normals(first,cols,rows)
	# A continuous shoulder-to-hem drape follows the loaded cloth's catenary.
	# Its front stays clear of the iron cuirass and joins the rear mantle at
	# the outside arm, leaving the clasp and collar free of intersecting edges.
	first = mesh.points.size()
	for row in range(25):
		var t := row / 24.0
		for col in range(33):
			var u := col / 32.0
			var x := .080 + .262*u + .036*t*t*u + .028*sin(PI*t)*sin(PI*u)
			var y := 1.467 - .058*u - .055*u*u - t*(.68+.13*u)
			var front := .070 + .075*sin(PI*u) + .165*(1.-exp(-7.*t))
			var z := front*(1.-.62*u*u) - .036*t*t*u
			var fold := .008*sin(u*28.+t*1.8)+.0035*sin(u*51.-t*2.)
			z += fold*(.3+.7*t)
			y += .006*sin(u*20.+t*2.)*t*t
			var normal := Vector3(.38*u,.12,1.).normalized()
			var tint := cloth.darkened(.05 + .035*sin(u*28.+t*1.8))
			mesh.vert(Vector3(x,y,z),normal,Vector2(u,t),tint,mesh.SILK)
	mesh.grid(first,32,24)
	mesh.smooth_grid_normals(first,32,24)
	# Cord and bronze roundel fasten the mantle at the collar.
	mesh.rod(Vector3(-.112,1.411,.083), Vector3(.107,1.388,.106),
		.006, .006, Color("#653d32"), mesh.HAIR, 9)
	mesh.ball(Vector3(.109,1.392,.106),Vector3(.018,.018,.007),bronze,mesh.METAL,18,8)

static func shoulder_plates(mesh: Sculpt, shoulder: Vector3, side: float, iron: Color) -> void:
	for tier in range(3):
		for i in range(7):
			var start := -.35 * PI + i * .124 * PI
			var end := start + .143 * PI
			var first := mesh.points.size()
			for row in range(3):
				var v := float(row) / 2.
				var spread := .040 + .026*tier + .017*v
				for col in range(4):
					var u := float(col) / 3.
					var a := lerpf(start,end,u)
					var radial := Vector3(side*cos(a),0.0,sin(a))
					var edge := .007 * sin(PI*u)
					var y := .041 - .043*tier - .059*v - edge*v
					var p := shoulder + radial*(spread + .017*sin(PI*v)) + Vector3(0,y,0)
					var normal := (radial + Vector3.UP*(.55-.23*v)).normalized()
					mesh.vert(p,normal,Vector2(u,v),iron.darkened(.06*(i%3)),mesh.METAL)
			mesh.grid(first,3,2)
			var angle := (start+end)/2.
			var rivet := shoulder + Vector3(side*cos(angle)*(.058+.026*tier),.022-.043*tier,sin(angle)*(.058+.026*tier))
			if not mesh.battlefield_lod:
				mesh.ball(rivet,Vector3(.0035,.0035,.0035),Color("#9c7f50"),mesh.METAL,7,4)


static func bamboo_roll(mesh: Sculpt) -> void:
	var grip := Vector3(.225, .995, .324)
	var axis := Vector3(.32, .82, -.22).normalized()
	var side := axis.cross(Vector3.BACK).normalized()
	var front := axis.cross(side).normalized()
	var length := .139
	var radius := .029
	var bamboo := Color("#a18352")
	var twine := Color("#4e332c")
	mesh.rod(grip - axis * length, grip + axis * length, radius, radius, bamboo, mesh.WOOD, 16)
	for i in range(14):
		var a := TAU * i / 14.0
		var edge := grip + (cos(a) * side + sin(a) * front) * radius
		mesh.rod(edge-axis*length, edge+axis*length, .004, .004,
			bamboo.darkened(.055 * (i % 3)), mesh.WOOD, 6)
	for separation in [-.082,.075]:
		var p: Vector3 = grip + axis * separation
		mesh.rod(p, p + axis * .008, radius + .005, radius + .005, twine, mesh.HAIR, 18)
