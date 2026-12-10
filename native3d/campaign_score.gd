extends PanelContainer

const Palette=preload("res://campaign_theme.gd")
const Thumbnail=preload("res://officer_thumbnail.gd")
const SIDE_TINT=[Color("#78b8b0"),Color("#c58060")]
var heading:=Palette.label("",24,Palette.GOLD)
var captions:Array[Label]=[]
var gauges:Array[ProgressBar]=[]
var names:Array[Label]=[]
var images:Array[TextureRect]=[]
var slots:Array[HBoxContainer]=[]

func _ready() -> void:
	mouse_filter=Control.MOUSE_FILTER_IGNORE
	add_theme_stylebox_override("panel",Palette.panel(14,10))
	var layout:=VBoxContainer.new()
	layout.mouse_filter=Control.MOUSE_FILTER_IGNORE
	add_child(layout)
	layout.add_child(heading)
	heading.text_overrun_behavior=TextServer.OVERRUN_TRIM_ELLIPSIS
	var officers:=HBoxContainer.new()
	officers.mouse_filter=Control.MOUSE_FILTER_IGNORE
	layout.add_child(officers)
	for i in 3:
		var slot:=HBoxContainer.new()
		slot.mouse_filter=Control.MOUSE_FILTER_IGNORE
		slot.size_flags_horizontal=Control.SIZE_EXPAND_FILL
		slot.add_theme_constant_override("separation",8)
		officers.add_child(slot)
		slots.append(slot)
		var portrait:=TextureRect.new()
		portrait.mouse_filter=Control.MOUSE_FILTER_IGNORE
		portrait.expand_mode=TextureRect.EXPAND_IGNORE_SIZE
		portrait.custom_minimum_size=Vector2(39,39)
		slot.add_child(portrait)
		images.append(portrait)
		var name_tag:=Palette.label("",16)
		slot.add_child(name_tag)
		names.append(name_tag)
	var row:=HBoxContainer.new()
	row.mouse_filter=Control.MOUSE_FILTER_IGNORE
	row.add_theme_constant_override("separation",16)
	layout.add_child(row)
	for side in 2:
		var group:=VBoxContainer.new()
		group.mouse_filter=Control.MOUSE_FILTER_IGNORE
		group.size_flags_horizontal=Control.SIZE_EXPAND_FILL
		row.add_child(group)
		var label:=Palette.label("",17)
		group.add_child(label)
		captions.append(label)
		var bar:=ProgressBar.new()
		bar.mouse_filter=Control.MOUSE_FILTER_IGNORE
		bar.show_percentage=false
		bar.custom_minimum_size.y=7
		bar.add_theme_stylebox_override("background",Palette.box(Palette.DEEP,Palette.RULE,0,0))
		bar.add_theme_stylebox_override("fill",Palette.box(SIDE_TINT[side],SIDE_TINT[side],0,0))
		group.add_child(bar)
		gauges.append(bar)
	hide()

func present(battle:Dictionary,replaying:bool,officers:Array) -> void:
	var attack=battle.get("attack")
	var defense=battle.get("defense")
	if not attack is Array or attack.size()!=2 or not defense is Array or defense.size()!=2:
		hide()
		return
	var sides:=[defense,attack] if battle.get("defending",false) else [attack,defense]
	var step=battle.get("frame")
	for i in slots.size():
		slots[i].visible=i<officers.size()
		if i<officers.size():
			var person:Dictionary=officers[i]
			var id:=str(person.get("id",""))
			images[i].texture=Thumbnail.for_id(id)
			names[i].text=str(person.get("name",""))
			var acting:bool=replaying and step is Dictionary and step.get("actorId")==id
			names[i].add_theme_color_override("font_color",Palette.GOLD if acting else Palette.TEXT)
	var live:bool=replaying and step is Dictionary and not step.get("friendly",[]).is_empty() and step.get("enemy") is Dictionary
	var left:=[int(sides[0][1]),int(sides[1][1])]
	var initial:=[int(sides[0][0]),int(sides[1][0])]
	heading.text="战果　"+str(battle.get("outcome","收兵"))
	if live:
		left[0]=0
		for officer in step.friendly:left[0]+=int(officer.troops)
		left[1]=int(step.enemy.troops)
		if not step.has("settlement"):
			var wave=battle.get("waveStart")
			initial=wave if wave is Array and wave.size()==2 else [-1,-1]
		heading.text=("第 %d 回合　" % int(step.round) if int(step.round)>0 else "接阵　")+str(step.title)
	var labels:Array=battle.get("labels",["我方","敌方"])
	for i in 2:
		var label:=str(labels[i])
		var strength:=int(initial[i])
		captions[i].text="%s　%d / %d" % [label,left[i],strength] if strength>=0 else "%s　%d" % [label,left[i]]
		gauges[i].visible=strength>=0
		gauges[i].max_value=maxi(1,strength)
		gauges[i].value=left[i]
	show()
