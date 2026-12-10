extends RefCounted

const SAVE := "user://river-march.cfg"
const ROAD_SECONDS := 9
const ENGAGEMENT_SECONDS := 3
const HISTORY_LIMIT := 30
const DETACHMENTS := {
	"army": [
		["赵云","骑军","officer-zhaoyun",56],
		["法正","弓军","officer-fazheng",48],
		["廖化","步军","officer-liaohua",40],
	],
	"guards": [
		["渡口盾队","步军","result-shield",38],
		["芦岸弓队","弓军","result-archer",30],
		["河防骑队","骑军","result-cavalry",24],
	],
}
var issued := 0
var sequence := 0
var pending_result := false
var lineup: Dictionary = {}
var report: Dictionary = {}
var history: Array = []
var guide_hidden := false
var clock_floor := 0

func load_orders() -> void:
	var file := ConfigFile.new()
	if file.load(SAVE) == OK:
		issued = file.get_value("field","issued",0)
		report = file.get_value("field","report",{})
		guide_hidden = file.get_value("field","guide_hidden",false)
		clock_floor = file.get_value("field","clock",0)
		lineup = file.get_value("field","lineup",{})
		history = file.get_value("field","history",[])
		sequence = file.get_value("field","sequence",0)
		pending_result = file.get_value("field","pending_result",false)
		if not report.is_empty() and not report.has("id"):
			sequence += 1
			report["id"] = sequence
			history.push_front(report)
			save_orders()
	advance()

func save_orders() -> void:
	var file := ConfigFile.new()
	file.set_value("field","issued",issued)
	file.set_value("field","report",report)
	file.set_value("field","guide_hidden",guide_hidden)
	file.set_value("field","clock",clock_floor)
	file.set_value("field","lineup",lineup)
	file.set_value("field","history",history)
	file.set_value("field","sequence",sequence)
	file.set_value("field","pending_result",pending_result)
	var temp := SAVE+".new"
	if file.save(temp) != OK or DirAccess.rename_absolute(temp,SAVE) != OK:
		push_error("军令未能写入样片存档")

func now() -> int:
	clock_floor = maxi(clock_floor,int(Time.get_unix_time_from_system()))
	return clock_floor

func start() -> void:
	if phase() != "ready":
		return
	issued = now()
	lineup = {}
	for side in DETACHMENTS:
		lineup[side] = []
		for unit in DETACHMENTS[side]:
			lineup[side].append({"name":unit[0],"arm":unit[1],"art":unit[2],"start":unit[3],"left":unit[3]})
	save_orders()

func phase() -> String:
	if not report.is_empty():
		return "reported"
	if issued == 0:
		return "ready"
	return "marching" if now()-issued<ROAD_SECONDS else "engaged"

func progress() -> float:
	return clampf(float(now()-issued)/ROAD_SECONDS,0,1) if issued>0 else 0.0

func remaining() -> int:
	var duration := ROAD_SECONDS if phase()=="marching" else ROAD_SECONDS+ENGAGEMENT_SECONDS
	return maxi(0,issued+duration-now())

func troop_count(units:Array) -> int:
	var total := 0
	for unit in units:
		total += int(unit.left)
	return total

# Allocate each round's simultaneous losses to the detachments then in the field.
func take_losses(units:Array, loss:int) -> void:
	var total := troop_count(units)
	if total == 0:
		return
	var fractions: Array[int] = []
	var assigned := 0
	for unit in units:
		var weighted := int(unit.left)*loss
		var share := floori(float(weighted)/total)
		fractions.append(weighted % total)
		unit.left -= share
		assigned += share
	for step in range(loss-assigned):
		var index := fractions.find(fractions.max())
		units[index].left -= 1
		fractions[index] = -1

func advance() -> bool:
	if issued == 0 or not report.is_empty() or now()-issued<ROAD_SECONDS+ENGAGEMENT_SECONDS:
		return false
	var squads := lineup.duplicate(true)
	var army := troop_count(squads.army) if squads.has("army") else 144
	var guards := troop_count(squads.guards) if squads.has("guards") else 92
	var before := {"army":army,"guards":guards}
	var rounds := []
	while army>0 and guards>0:
		var inflicted := mini(guards,maxi(1,roundi(army*0.22)))
		var lost := mini(army,maxi(1,roundi(guards*0.18)))
		if not squads.is_empty():
			take_losses(squads.army,lost)
			take_losses(squads.guards,inflicted)
		army -= lost
		guards -= inflicted
		rounds.append({"inflicted":inflicted,"lost":lost})
	sequence += 1
	report = {"id":sequence,"at":issued+ROAD_SECONDS+ENGAGEMENT_SECONDS,"site":"麦汀",
		"army":army,"guards":guards,"before":before,"units":squads,"rounds":rounds}
	history.push_front(report)
	if history.size()>HISTORY_LIMIT:
		history.pop_back()
	pending_result = true
	save_orders()
	return true

func mark_presented() -> void:
	if pending_result:
		pending_result = false
		save_orders()

func reset_trial() -> void:
	if phase()=="reported":
		issued=0
		report={}
		lineup={}
		pending_result=false
		save_orders()
