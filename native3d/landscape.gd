extends Node3D

var soil_noise := FastNoiseLite.new()
var hill_noise := FastNoiseLite.new()
var rng := RandomNumberGenerator.new()
var campaign_extent := false
var woodlots:Array[MultiMesh]=[]
const RIVER_LEVEL := 0.4

func river_z(x: float) -> float:
	return 22.0 + 2.4 * sin(x * 0.062) + 1.6 * sin(x * 0.127 + 0.7)

func ground_y(x: float, z: float) -> float:
	var shore := absf(z - river_z(x)) - 7.8
	var land := smoothstep(-2.5, 6.5, shore)
	var fine := soil_noise.get_noise_2d(x, z)
	var broad := hill_noise.get_noise_2d(x, z)
	var hill := smoothstep(20, 70, -z) * (12 + 10 * sin(x * 0.066) + 19 * broad)
	hill += smoothstep(36, 77, absf(x)) * (7.0 + 8.0 * broad)
	var y := lerpf(-1.7, 2.25 + fine * .76 + broad * 2.0 + hill, land)
	var beyond_wall := maxf(maxf(-21.0 - x, x - 11.0), maxf(-18.0 - z, z - 7.0))
	return lerpf(2.0, y, smoothstep(0, 5, beyond_wall))

func build() -> void:
	rng.seed = 1646
	soil_noise.seed = 372
	soil_noise.frequency = 0.14
	hill_noise.seed = 412
	hill_noise.frequency = 0.026
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	var nx := 220
	var nz := 160
	var step := 1.0
	for j in range(nz + 1):
		for i in range(nx + 1):
			var x := (i - nx / 2) * step
			var z := (j - nz / 2) * step - 10
			if campaign_extent:
				x += signf(x)*maxf(0.0,absf(x)-85.0)*2.5
				z += signf(z)*maxf(0.0,absf(z)-58.0)*4.5
			var y := ground_y(x,z)
			var slope := Vector3(ground_y(x-0.25,z) - ground_y(x+0.25,z),0.5,ground_y(x,z-0.25) - ground_y(x,z+0.25)).normalized()
			var shore := smoothstep(0, 5, absf(z-river_z(x))-7.0)
			var moss := Color("#8c9a73").lerp(Color("#526c54"), clampf(0.45 + hill_noise.get_noise_2d(x*1.8,z*1.8),0,1))
			var tint := Color("#b2a185").lerp(moss,shore)
			tint = tint.lerp(Color("#737370"),clampf((0.88-slope.y)*2.9,0,1))
			surface.set_color(tint)
			surface.set_normal(slope)
			surface.set_uv(Vector2(x,z)/5.2)
			surface.add_vertex(Vector3(x,y,z))
	for j in range(nz):
		for i in range(nx):
			var a := j*(nx+1)+i
			for k in [a,a+1,a+nx+1,a+1,a+nx+2,a+nx+1]:
				surface.add_index(k)
	var ground := MeshInstance3D.new()
	ground.mesh = surface.commit()
	var material := ShaderMaterial.new()
	material.shader=preload("res://terrain.gdshader")
	material.set_shader_parameter("meadow",preload("res://art/meadow.webp"))
	ground.material_override = material
	add_child(ground)
	_make_water()
	_make_trees()
	_make_shore()
	_make_ridges()
	_make_reeds()

func _make_reeds() -> void:
	var clump:=SurfaceTool.new()
	clump.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 22:
		var azimuth:=rng.randf_range(0,TAU)
		var outward:=Vector3(cos(azimuth),0,sin(azimuth))
		var foot:=outward*rng.randf_range(.02,.42)
		var side:=outward.cross(Vector3.UP)*rng.randf_range(.023,.047)
		var middle:=foot+outward*.075+Vector3.UP*rng.randf_range(.32,.53)
		var tip:=middle+outward*rng.randf_range(.16,.39)+Vector3.UP*rng.randf_range(.19,.62)
		var normal:=(outward+Vector3.UP*.65).normalized()
		var top_color:=Color("#b6a87c") if i%4==0 else Color("#889447")
		for vertex:Vector3 in [foot-side,foot+side,middle+side,foot-side,middle+side,middle-side,middle-side,middle+side,tip]:
			clump.set_normal(normal)
			clump.set_color(Color("#4b5739").lerp(top_color,clampf(vertex.y,0,1)))
			clump.add_vertex(vertex)
	var leaf:=ShaderMaterial.new()
	leaf.shader=preload("res://river_reeds.gdshader")
	clump.set_material(leaf)
	var plants:=MultiMesh.new()
	plants.transform_format=MultiMesh.TRANSFORM_3D
	plants.mesh=clump.commit()
	var poses:Array[Transform3D]=[]
	for i in 600:
		var x:=rng.randf_range(-88,100)
		var bank:=1. if rng.randf()>.5 else -1.
		var z:=river_z(x)+bank*rng.randf_range(8.7,12.0)
		var y:=ground_y(x,z)
		if y<RIVER_LEVEL-.18 or y>RIVER_LEVEL+1.6 or (bank<0 and x>-11 and x<0):
			continue
		if hill_noise.get_noise_2d(x*3.2,z*2.3)<-.14:continue
		var shape:=Basis(Vector3.UP,rng.randf_range(0,TAU)).scaled(Vector3.ONE*rng.randf_range(.64,1.35))
		poses.append(Transform3D(shape,Vector3(x,y-.05,z)))
	plants.instance_count=poses.size()
	for i in poses.size():plants.set_instance_transform(i,poses[i])
	var bank_grass:=MultiMeshInstance3D.new()
	bank_grass.multimesh=plants
	bank_grass.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(bank_grass)

func _make_water() -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	var edge := 172 if campaign_extent else 110
	for x in range(-edge,edge+2,2):
		for side in [-1,1]:
			var z: float = river_z(x)+side*10.3
			st.set_uv(Vector2(x,z))
			st.add_vertex(Vector3(x,RIVER_LEVEL,z))
	var node := MeshInstance3D.new()
	node.mesh = st.commit()
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://river.gdshader")
	node.material_override = mat
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(node)

func route(t: float) -> Vector3:
	var x := lerpf(-5,25,t)
	var z := 7.0 + 3.6 * sin(t*PI) - 3.2*t
	return Vector3(x,ground_y(x,z)+0.1,z)

func _make_trees() -> void:
	var placements: Array[Transform3D] = []
	for i in range(1420):
		var x := rng.randf_range(-86,87)
		var z := rng.randf_range(-73,61)
		if x > -22 and x < 12 and z > -19 and z < 8:
			continue
		if x>19.0 and x<32.0 and z>-7.0 and z<4.8:
			continue
		if absf(z-river_z(x)) < 11.2 or (x > -8 and x < 32 and z > 0 and z < 16):
			continue
		if hill_noise.get_noise_2d(x*2+78,z*2+54)<-0.12:
			continue
		var h := rng.randf_range(2.1,4.7)
		var basis3 := Basis(Vector3.UP,rng.randf_range(0,TAU)).scaled(Vector3(h,h*rng.randf_range(.9,1.18),h))
		placements.append(Transform3D(basis3,Vector3(x,ground_y(x,z),z)))
	var grove=preload("res://grove.gd")
	for variant in 3:
		var mm:=MultiMesh.new()
		mm.transform_format=MultiMesh.TRANSFORM_3D
		mm.mesh=grove.new().make(219+variant*17)
		mm.instance_count=ceili((placements.size()-variant)/3.0)
		var idx:=0
		for i in range(variant,placements.size(),3):
			mm.set_instance_transform(idx,placements[i])
			idx+=1
		var group:=MultiMeshInstance3D.new()
		group.multimesh=mm
		add_child(group)
		woodlots.append(mm)

func clear_worksites(sites:Array[Vector3]) -> void:
	for woodlot in woodlots:
		var count:=0
		for i in woodlot.instance_count:
			var pose:=woodlot.get_instance_transform(i)
			var p:=pose.origin
			var blocked:=false
			for site in sites:
				if Vector2(p.x-site.x,p.z-site.z).length_squared()<site.y*site.y:
					blocked=true
					break
			if not blocked:
				if count!=i:woodlot.set_instance_transform(count,pose)
				count+=1
		woodlot.visible_instance_count=count

# Faceted river stones interrupt the flat waterline, in a single instanced draw.
func _make_shore() -> void:
	var boulder := SphereMesh.new()
	boulder.radial_segments=8
	boulder.rings=3
	var rock := StandardMaterial3D.new()
	rock.roughness=.99
	rock.vertex_color_use_as_albedo=true
	rock.vertex_color_is_srgb=true
	boulder.material=rock
	var mm := MultiMesh.new()
	mm.transform_format=MultiMesh.TRANSFORM_3D
	mm.use_colors=true
	var raw := boulder.get_mesh_arrays()
	var points:PackedVector3Array=raw[Mesh.ARRAY_VERTEX]
	for k in points.size():
		var v:=points[k]
		var pinch:=1.0+.26*sin(v.x*23+v.y*8)*cos(v.z*16)
		points[k]=Vector3(v.x*pinch,clampf(v.y,-.41,.33)+.12*v.z,v.z*pinch)
	raw[Mesh.ARRAY_VERTEX]=points
	var stone_mesh:=ArrayMesh.new()
	stone_mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,raw)
	var stone_mat:=ShaderMaterial.new()
	stone_mat.shader=preload("res://bank-stone.gdshader")
	stone_mesh.surface_set_material(0,stone_mat)
	mm.mesh=stone_mesh
	mm.instance_count=540
	for i in mm.instance_count:
		var x := rng.randf_range(-71,74)
		var sign_z := 1.0 if rng.randf()>.52 else -1.0
		var z := river_z(x) + sign_z*(9.6+1.6*sin(x*1.7)+rng.randf_range(-1.4,2.1))
		if x > -10.5 and x < -2 and z>6 and z<22:
			z += 18
		if x>=-6 and x<=26 and absf(z-route(clampf((x+5)/30.0,0,1)).z)<2.0:
			z += 5
		var h := rng.randf_range(.17,1.12)
		var basis3 := Basis(Vector3.UP,rng.randf_range(0,TAU)).rotated(Vector3.RIGHT,rng.randf_range(-.3,.3))
		basis3=basis3.scaled(Vector3(h*rng.randf_range(.7,1.7),h*.6,h*rng.randf_range(.8,1.5)))
		mm.set_instance_transform(i,Transform3D(basis3,Vector3(x,ground_y(x,z)+h*.11,z)))
		mm.set_instance_color(i,Color("#827f70").lerp(Color("#555b59"),rng.randf()))
	var stones := MultiMeshInstance3D.new()
	stones.multimesh=mm
	add_child(stones)

# Distant peaks overlap in successive layers so orbiting keeps a natural skyline.
func _make_ridges() -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for ring in range(3):
		var radius := (180.0 if campaign_extent else 101.0) + ring*26
		var base := 2.0 + ring*2
		for i in range(160):
			var corners: Array[Vector3] = []
			for j in [i,i+1]:
				var angle:float=j*TAU/160.0
				var unit:=Vector3(sin(angle),0,cos(angle))
				var ridge:=10 + 8*sin(angle*5.1+ring) + 7*sin(angle*14.0+ring*.8)
				ridge += 10*absf(hill_noise.get_noise_2d(unit.x*210+ring*47,unit.z*210))
				corners.append(unit*(radius-15)+Vector3.UP*base)
				corners.append(unit*radius+Vector3.UP*(base+ridge+ring*3.0))
			var shade := Color("#788b83").lerp(Color("#98a9a7"),ring/3.0)
			st.set_color(shade)
			st.set_normal(Vector3.UP)
			for k in [0,1,2,2,1,3]: st.add_vertex(corners[k])
	var node:=MeshInstance3D.new()
	node.mesh=st.commit()
	var mat:=StandardMaterial3D.new()
	mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo=true
	mat.vertex_color_is_srgb=true
	mat.cull_mode=BaseMaterial3D.CULL_DISABLED
	node.material_override=mat
	node.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(node)
