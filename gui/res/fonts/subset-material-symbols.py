import json, subprocess, sys
names = """arrow_back check chevron_right sports_esports videogame_asset_off fit_screen public hdr_on mic mic_off tune add
power_settings_new high_quality bedtime settings signal_cellular_alt monitoring volume_up download info battery_horiz_075 close
refresh wifi lan person inventory_2 keyboard equalizer play_arrow link check_circle radio_button_unchecked error warning schedule update""".split()
cps = dict(l.split() for l in open("ms.codepoints") if l.strip())
missing = [n for n in names if n not in cps]
assert not missing, missing
uni = ",".join("U+" + cps[n].upper() for n in names)
subprocess.run(["pyftsubset", "ms.ttf", f"--unicodes={uni}", "--layout-features=*", "--output-file=MaterialSymbolsRounded.ttf"], check=True)
json.dump({n: cps[n] for n in names}, open("cps.json", "w"), indent=1)
print(len(names), "icons")
