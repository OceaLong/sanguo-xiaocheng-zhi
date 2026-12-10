extends Node3D

# Two shallow-draft ferries at the military quay, built from shaped wooden strakes.
var mesh_builder := SurfaceTool.new()

func build() -> void:
	mesh_builder.begin(Mesh.PRIMITIVE_TRIANGLES)
	_boat(Vector3(-5.3,.57,19.1),-.18,1.0,true)
	_boat(Vector3(-10,.55,17.7),.20,.74,false)
	mesh_builder.index()
	var detail := MeshInstance3D.new()
	detail.mesh=mesh_builder.commit()
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo=true
	mat.vertex_color_is_srgb=true
	mat.roughness=.93
	mat.cull_mode=BaseMaterial3D.CULL_DISABLED
	detail.material_override=mat
	add_child(detail)

func _face(a:Vector3,b:Vector3,c:Vector3,d:Vector3,color:Color) -> void:
	var n := (b-a).cross(d-a).normalized()
	mesh_builder.set_normal(n)
	mesh_builder.set_color(color)
	for p in [a,c,b,a,d,c]: mesh_builder.add_vertex(p)

func _rail(a:Vector3,b:Vector3,r:float,color:Color) -> void:
	var dir := (b-a).normalized()
	var across := dir.cross(Vector3.RIGHT if absf(dir.y)>.95 else Vector3.UP).normalized()*r
	var up := across.cross(dir).normalized()*r
	var corners := [across+up,across-up,-across-up,-across+up]
	for k in 4:
		var u:Vector3=corners[k]
		var v:Vector3=corners[(k+1)%4]
		_face(a+u,a+v,b+v,b+u,color)

func _boat(origin:Vector3,angle:float,size:float,sail:bool) -> void:
	var frame:=Transform3D(Basis(Vector3.UP,angle).scaled(Vector3.ONE*size),origin)
	var deck := Color("#766149")
	var hull := Color("#44382f")
	for i in 12:
		var t := i/12.0
		var u := (i+1)/12.0
		var x := (t-.5)*6.0
		var xx := (u-.5)*6.0
		var w := .14+.76*pow(sin(t*PI),.64)
		var ww := .14+.76*pow(maxf(0,sin(u*PI)),.64)
		var h := .49+.32*pow(absf(t*2-1),3)
		var hh := .49+.32*pow(absf(u*2-1),3)
		_face(frame*Vector3(x,h,-w),frame*Vector3(x,h,w),frame*Vector3(xx,hh,ww),frame*Vector3(xx,hh,-ww),deck.darkened(.04*(i%3)))
		for side:float in [-1.0,1.0]:
			var a := frame*Vector3(x,h,w*side)
			var b := frame*Vector3(xx,hh,ww*side)
			_face(a,b,frame*Vector3(xx,-.15,ww*.55*side),frame*Vector3(x,-.15,w*.55*side),hull)
			_rail(a,b,.038,Color("#ad8d60"))
	if sail:
		var mast := frame*Vector3(-.34,.48,0)
		var peak := frame*Vector3(-.34,4.7,0)
		_rail(mast,peak,.052,Color("#59432e"))
		for tier in 5:
			var y := 1.22+tier*.62
			var inset := .08*tier
			var a := frame*Vector3(-.71,y,-1.53+inset)
			var b := frame*Vector3(-.24,y+.27,1.43-inset)
			var c := frame*Vector3(-.27,y+.89,1.35-inset)
			var d := frame*Vector3(-.73,y+.62,-1.46+inset)
			_face(a,b,c,d,Color("#b39976").lightened(.03*(tier%2)))
			_rail(a,b,.034,Color("#796348"))
		_rail(peak,frame*Vector3(2.55,.71,0),.016,Color("#5c5144"))
		_rail(peak,frame*Vector3(-2.58,.72,0),.016,Color("#5c5144"))
	else:
		for x in [-.6,.6]:
			_rail(frame*Vector3(x,.54,-.72),frame*Vector3(x,.54,.72),.05,deck.lightened(.13))
