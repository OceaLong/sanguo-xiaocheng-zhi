shader_type spatial;
varying vec3 p;
void vertex() { p=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz; }
void fragment() {
	float stratum=.5+.5*sin(12.*p.y+2.6*p.x+1.4*sin(3.*p.z));
	float grain=fract(sin(dot(floor(p*99.),vec3(21.7,7.53,89.2)))*3298.23);
	ALBEDO = mix(vec3(.13,.145,.142),vec3(.27,.269,.235),stratum*.41+grain*.23);
	ROUGHNESS=.94;
}
