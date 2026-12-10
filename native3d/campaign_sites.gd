extends "res://village.gd"

# County workshops share the fort's timber, roof and masonry material. Ridge
# terraces and stacked timber have their own silhouettes at the strategic scale.
func make(product:String,material:Material) -> Mesh:
	rng.seed=196+product.hash()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	match product:
		"wood": _lumber_yard()
		"iron": _quarry()
		_: _farm()
	surface.index()
	surface.set_material(material)
	return surface.commit()

func _farm() -> void:
	_pavilion(-1.8,-.7,-.06,1.74,1.13,1.03,Color("#64594a"))
	for i in 6:
		var x:=float(i)*.40-.30
		var z:=.41 if i%3==0 else .33
		_box(Vector3(x,.035,z),Vector3(.34,.18,2.48),Color("#7d683d"))
		_box(Vector3(x,.14,z),Vector3(.22,.13,2.32),Color("#a38e53"))
	for end in [-1.0,1.0]:
		_beam(Vector3(-2.8,.19,1.55*end),Vector3(-1.1,.19,1.55*end),.085,TIMBER)

func _lumber_yard() -> void:
	_pavilion(-1.25,-.8,-.06,1.9,1.18,.91,TILE)
	for row in 3:
		for j in (4-row):
			var z:=.12*row+j*.32+.17
			var y:=.13+row*.25
			_beam(Vector3(-.37,y,z),Vector3(1.75-.07*j,y,z+.035),.25,Color("#826344"))
	var beam_top:=Vector3(1.4,1.65,-.94)
	for x in [.81,1.97]:
		_beam(Vector3(x,.01,-.98),beam_top,.13,TIMBER)

func _quarry() -> void:
	_pavilion(-1.65,-.9,-.06,1.65,1.16,.91,Color("#5c5d58"))
	var apex:=Vector3(.95,2.27,-.52)
	for foot in [Vector3(.19,0,-1.14),Vector3(1.72,0,-1.16),Vector3(1.02,0,.16)]:
		_beam(foot,apex,.15,BEAM)
	_beam(apex+Vector3(0,-.15,0),Vector3(.89,.65,-.30),.056,TIMBER)
	for i in 14:
		var x:=rng.randf_range(-.93,1.27)
		var z:=rng.randf_range(.42,1.55)
		var height:=rng.randf_range(.16,.52)
		_box(Vector3(x,height*.35,z),Vector3(rng.randf_range(.31,.66),height,rng.randf_range(.35,.76)),_tint(Color("#56595a"),.19))
