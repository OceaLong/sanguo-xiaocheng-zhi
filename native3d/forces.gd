extends Node3D

var groups: Array[Node3D] = []
var standards: Array[MeshInstance3D] = []

func _batch(parent: Node3D, shape: Mesh, color: Color, instances: Array) -> void:
	var mat := StandardMaterial3D.new()
	mat.albedo_color=color
	mat.roughness=.82
	var mesh := MultiMesh.new()
	mesh.transform_format=MultiMesh.TRANSFORM_3D
	mesh.mesh=shape
	mesh.instance_count=instances.size()
	for i in instances.size():
		mesh.set_instance_transform(i,instances[i])
	var item := MultiMeshInstance3D.new()
	item.multimesh=mesh
	item.material_override=mat
	parent.add_child(item)

func _shape(radius: float, height: float, top: float) -> CylinderMesh:
	var mesh := CylinderMesh.new()
	mesh.radial_segments=8
	mesh.rings=0
	mesh.bottom_radius=radius
	mesh.top_radius=top
	mesh.height=height
	return mesh

func build(sides:Array[bool]=[true,false]) -> void:
	for i in sides.size():
		var friendly:bool = sides[i]
		var cohort := Node3D.new()
		groups.append(cohort)
		add_child(cohort)
		var bodies := []
		var helmets := []
		var spears := []
		var legs := []
		var faces := []
		var skirts := []
		var belts := []
		var arms := []
		var shields := []
		for row in (4 if friendly else 3):
			for col in 4:
				var base := Vector3((row-1.5)*.59,0,(col-1.5)*.48)
				bodies.append(Transform3D(Basis.IDENTITY.scaled(Vector3(.80,1,1.06)),base+Vector3.UP*.63))
				skirts.append(Transform3D(Basis.IDENTITY,base+Vector3.UP*.42))
				belts.append(Transform3D(Basis.IDENTITY,base+Vector3.UP*.53))
				faces.append(Transform3D(Basis.IDENTITY,base+Vector3(.016,.852,0)))
				for flank in [-1.0,1.0]:
					arms.append(Transform3D(Basis(Vector3.BACK,.23),base+Vector3(.018,.62,.167*flank)))
				helmets.append(Transform3D(Basis.IDENTITY,base+Vector3.UP*.939))
				spears.append(Transform3D(Basis(Vector3.FORWARD,.14),base+Vector3(.18,.93,-.16)))
				for offset in [-.075,.075]:
					legs.append(Transform3D(Basis.IDENTITY,base+Vector3(0,.19,offset)))
				shields.append(Transform3D(Basis(Vector3.FORWARD,-.08),base+Vector3(.01,.49,.19)))
		_batch(cohort,_shape(.132,.27,.16),Color("#39616b") if friendly else Color("#95412e"),bodies)
		_batch(cohort,_shape(.116,.12,.052),Color("#52514b"),helmets)
		_batch(cohort,_shape(.155,.19,.115),Color("#424b50"),skirts)
		_batch(cohort,_shape(.143,.052,.14),Color("#533e32"),belts)
		var head := SphereMesh.new()
		head.radius=.085
		head.height=.195
		head.radial_segments=8
		head.rings=3
		_batch(cohort,head,Color("#b68b6a"),faces)
		_batch(cohort,_shape(.045,.24,.063),Color("#56625c"),arms)
		_batch(cohort,_shape(.016,1.74,.01),Color("#705739"),spears)
		_batch(cohort,_shape(.053,.38,.066),Color("#34383a"),legs)
		var board := BoxMesh.new()
		board.size=Vector3(.22,.32,.05)
		_batch(cohort,board,Color("#423e31"),shields)
		var pole := [_at(Vector3(-.5,1.48,0))]
		_batch(cohort,_shape(.032,2.96,.025),Color("#614c34"),pole)
		var cloth := MeshInstance3D.new()
		var standard := PlaneMesh.new()
		standard.orientation=PlaneMesh.FACE_Z
		standard.size=Vector2(1.42,.83)
		standard.subdivide_width=10
		cloth.mesh=standard
		cloth.position=Vector3(.21,2.47,0)
		var fabric := ShaderMaterial.new()
		fabric.shader=preload("res://banner.gdshader")
		fabric.set_shader_parameter("dye",Color("#325b6e") if friendly else Color("#a43d29"))
		cloth.material_override=fabric
		cohort.add_child(cloth)
		standards.append(cloth)

func _at(pos:Vector3) -> Transform3D:
	return Transform3D(Basis.IDENTITY,pos)
