shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;
uniform sampler2D timber : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D masonry : filter_linear_mipmap_anisotropic, repeat_enable;
varying vec3 local;
varying vec3 object_normal;

void vertex() {
	local=VERTEX;
	object_normal=NORMAL;
}
void fragment() {
	vec3 color=COLOR.rgb;
	if (!OUTPUT_IS_SRGB) {color=pow(color,vec3(2.2));}
	float type=UV2.x;
	float height=0.;
	ROUGHNESS=.82;
	SPECULAR=.26;
	if (type>5.5 && type<6.5) {
		vec3 direction=abs(object_normal);
		vec2 grain=direction.y>.65 ? local.xz*vec2(2.4,.32) : vec2(local.x+local.z,local.y)*vec2(.42,2.3);
		vec3 detail=texture(timber,grain).rgb;
		float pores=texture(timber,UV*6.+grain*.45).b;
		float wear=smoothstep(.66,.94,pores);
		color*=.68+.43*detail.b;
		color=mix(color,color*1.22+vec3(.014,.009,.003),wear*.12);
		ROUGHNESS=.49+.23*detail.b;
		height=detail.b;
	} else if (type>6.5 && type<7.5) {
		vec3 direction=abs(object_normal);
		vec2 p=direction.y>.65 ? local.xz : vec2(local.x+local.z,local.y);
		vec3 detail=texture(masonry,p*1.35).rgb;
		color*=.68+.52*detail.b;
		ROUGHNESS=.93;
		SPECULAR=.15;
		height=detail.b;
	} else if (type>7.5 && type<8.5) {
		float fibre=texture(masonry,UV*5.).b;
		color*=.90+.16*fibre;
		ROUGHNESS=.95;
		SPECULAR=.12;
	} else if (type>8.5) {
		float patina=texture(timber,UV*.7).b;
		color*=.79+.28*patina;
		ROUGHNESS=.31+.10*patina;
		SPECULAR=.42;
	} else if (type>2.5 && type<3.5) {
		float patina=texture(masonry,UV*8.).b;
		color*=.76+.30*patina;
		ROUGHNESS=.32+.24*patina;
		METALLIC=.57;
	} else {
		vec2 q=UV*vec2(68.,84.);
		float loom=.5+.5*sin(q.x)*cos(q.y);
		float visible=1.-smoothstep(.8,3.,length(fwidth(q)));
		color*=.92+.08*loom*visible;
		ROUGHNESS=.83;
		SPECULAR=.18;
	}
	// Subtle screen derivatives add pore relief without requiring extra geometry.
	NORMAL=normalize(NORMAL+vec3(-dFdx(height),dFdy(height),0.)*.11);
	ALBEDO=color;
}
