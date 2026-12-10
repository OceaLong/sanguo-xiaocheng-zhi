shader_type spatial;
render_mode cull_disabled;
uniform vec4 deep : source_color = vec4(.14,.32,.34,1.);
uniform vec4 shallows : source_color = vec4(.31,.44,.385,1.);
uniform vec4 sky_tint : source_color = vec4(.62,.72,.74,1.);
varying vec3 world_pos;

void vertex() {
	world_pos=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
}
void fragment() {
	vec2 p=world_pos.xz;
	float flow=TIME*.57;
	vec2 drift=vec2(sin(p.x*.21-p.y*.17+flow),cos(p.x*.09+p.y*.41-flow*.7));
	vec2 macro=p*.48+drift;
	float spread=length(fwidth(p));
	float fine=1.-smoothstep(.10,.50,spread);
	float swell=sin(dot(macro,vec2(.83,2.2))+1.45*sin(macro.x*.6)+flow);
	float ripple=sin(dot(p,vec2(1.8,8.3))+drift.x*1.46+flow*2.6);
	float crosswave=sin(dot(p,vec2(-3.1,6.7))-drift.y*1.2-flow*1.9);
	vec3 n=normalize(vec3(.027*swell+.022*fine*crosswave,1.,.034*swell+.032*fine*ripple));
	NORMAL=normalize(mat3(VIEW_MATRIX)*n);
	float channel=22.+2.4*sin(p.x*.062)+1.6*sin(p.x*.127+.7);
	float bank=smoothstep(4.8,9.85,abs(p.y-channel));
	vec3 eye=normalize(CAMERA_POSITION_WORLD-world_pos);
	float sky=pow(1.-max(dot(n,eye),0.),2.6);
	float crest=smoothstep(1.25,1.96,ripple+.92*crosswave);
	float light=.95+.038*swell+(.025*(ripple+crosswave)+.13*crest)*fine;
	ALBEDO=mix(mix(deep.rgb,shallows.rgb,bank),sky_tint.rgb,sky*.48)*light;
	ROUGHNESS=.38;
	SPECULAR=.38;
}
