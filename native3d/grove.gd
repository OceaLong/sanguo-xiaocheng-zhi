extends RefCounted

# A grove uses a small set of instanced, fully volumetric trees. Coarse indices
# share the same vertices as the detailed crown so the silhouette keeps its shape.
var rng:=RandomNumberGenerator.new()
var verts:=PackedVector3Array()
var normals:=PackedVector3Array()
var hues:=PackedColorArray()
var leaf_uv:=PackedVector2Array()
var index:=PackedInt32Array()
var distant:=PackedInt32Array()

func _vertex(p:Vector3,n:Vector3,c:Color,uv:Vector2=Vector2(-1,-1)) -> void:
	verts.append(p)
	normals.append(n.normalized())
	hues.append(c)
	leaf_uv.append(uv)

func _tri(indices:PackedInt32Array,a:int,b:int,c:int) -> void:
	indices.append(a);indices.append(b);indices.append(c)

func _branch(start:Vector3,end:Vector3,r0:float,r1:float) -> void:
	var axis:=(end-start).normalized()
	var u:=axis.cross(Vector3.RIGHT).normalized()
	var v:=u.cross(axis).normalized()
	var offset:=verts.size()
	for row in 2:
		for i in 6:
			var a:=TAU*i/6.0
			var out:=u*cos(a)+v*sin(a)
			var bark:=Color("#4c4a38").lerp(Color("#82795d"),rng.randf()*.7)
			_vertex((start if row==0 else end)+out*(r0 if row==0 else r1),out,bark)
	for i in 6:
		var a:=offset+i;var b:=offset+(i+1)%6
		for list in [index,distant]:
			_tri(list,a,a+6,b+6);_tri(list,a,b+6,b)

func _crown(centre:Vector3,radius:Vector3,tone:Color) -> void:
	# Three curved, intersecting twig surfaces retain a volumetric silhouette.
	# The original canopy cutout breaks up each edge into individual leaf groups.
	var phase:=rng.randf_range(0.,TAU)
	var columns:=6
	var rows:=4
	for plane in 3:
		var angle:=phase+PI*float(plane)/3.
		var right:=Vector3(cos(angle),0.,sin(angle))
		var forward:=Vector3(-sin(angle),0.,cos(angle))
		var offset:=verts.size()
		for row in range(rows+1):
			var v:=float(row)/rows
			for col in range(columns+1):
				var u:=float(col)/columns
				var x:=(u-.5)*2.
				var y:=(.5-v)*2.
				var bend:=(1.-x*x)*(.034+.018*cos(v*PI))
				var p:=centre+right*x*radius.x+Vector3.UP*y*radius.y+forward*bend
				var normal:=(forward*.65+right*x*.42+Vector3.UP*(.40+y*.25)).normalized()
				var shade:=tone.darkened(.18*(1.-v))
				_vertex(p,normal,shade,Vector2(u,v*.70))
		for step:int in [1,2]:
			var list:PackedInt32Array=index if step==1 else distant
			for row in range(0,rows,step):
				for col in range(0,columns,step):
					var a:=offset+row*(columns+1)+col
					var b:=a+step
					var lower:=step*(columns+1)
					_tri(list,a,b,b+lower)
					_tri(list,a,b+lower,a+lower)

func make(seed_value:int) -> ArrayMesh:
	rng.seed=seed_value
	_branch(Vector3.ZERO,Vector3(.03,.66,-.01),.042,.016)
	var dark:=Color("#3c513a").lerp(Color("#58633b"),rng.randf())
	var light:=Color("#718249").lerp(Color("#95894c"),rng.randf()*.65)
	var n:=7
	var top:=rng.randf_range(.95,1.15)
	for i in n:
		var a:=i*2.4+rng.randf_range(-.16,.16)
		var reach:=rng.randf_range(.19,.32)*(1.0-float(i)/n*.45)
		var h:=(.53+float(i)/n*.40)*top
		var outer:=Vector3(cos(a)*reach,h,sin(a)*reach)
		var fork:=outer*.62+Vector3.UP*.12
		_branch(Vector3(.01,h*.58,0),fork,.018,.010)
		_branch(fork,outer,.011,.004)
		var r:=rng.randf_range(.16,.23)*(1.0-float(i)/n*.22)
		_crown(outer,Vector3(r*1.18,r*.86,r),dark.lerp(light,.20+.67*float(i)/n))
		var sprig:=Vector3(-sin(a),.25,cos(a))*.102
		_crown(outer+sprig,Vector3(r*.71,r*.69,r*.73),dark.lerp(light,rng.randf_range(.24,.74)))
	_crown(Vector3(.018,top-.13,-.018),Vector3(.19,.16,.20),light)
	var arr:=[]
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX]=verts;arr[Mesh.ARRAY_NORMAL]=normals;arr[Mesh.ARRAY_COLOR]=hues;arr[Mesh.ARRAY_INDEX]=index
	arr[Mesh.ARRAY_TEX_UV]=leaf_uv
	var mesh:=ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arr,[],{.11:distant})
	var mat:=ShaderMaterial.new()
	mat.shader=preload("res://canopy.gdshader")
	mat.set_shader_parameter("leaves",preload("res://art/hackberry.webp"))
	mesh.surface_set_material(0,mat)
	return mesh
