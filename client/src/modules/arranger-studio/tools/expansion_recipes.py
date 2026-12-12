"""R15 recipes: which pinned open sample sets become which Sound Library presets. See expansion_build.py for the engine."""
from expansion_build import drum_files, hit_files, mic_hit, note_files, pitched, files

SOURCES = {
    'body': dict(dir='body_percussion', repo='sfzinstruments/body_percussion', license='CC0-1.0', licenseFile='LICENSE', credit='Body Percussion (sfzinstruments)'),
    'osiris': dict(dir='Osiris_Piano', repo='sfzinstruments/Osiris_Piano', license='CC0-1.0', licenseFile='LICENSE', credit='Osiris Piano (sfzinstruments)'),
    'scary': dict(dir='karoryfer.scarypiano', repo='sfzinstruments/karoryfer.scarypiano', license='CC0-1.0', licenseFile='LICENSE',
                  credit='Karoryfer Samples — Scarypiano (from University of Iowa Electronic Music Studios piano samples)'),
    'greg': dict(dir='GregSullivan.E-Pianos', repo='sfzinstruments/GregSullivan.E-Pianos', license='CC-BY-3.0', licenseFile='LICENSE',
                 credit='Greg Sullivan E-Pianos (CP80, Pianet T, Wurlitzer EP200); SFZ by kinwie'),
    'cello': dict(dir='karoryfer-bigcat.cello', repo='sfzinstruments/karoryfer-bigcat.cello', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer x bigcat cello (Kamila Borowiak)'),
    'cyborgs': dict(dir='karoryfer.string-cyborgs', repo='sfzinstruments/karoryfer.string-cyborgs', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — String Cyborgs'),
    'tuba': dict(dir='karoryfer.war-tuba', repo='sfzinstruments/karoryfer.war-tuba', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — War Tuba (Jakub Lewicki)'),
    'weresax': dict(dir='karoryfer.weresax', repo='sfzinstruments/karoryfer.weresax', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Weresax'),
    'bearsax': dict(dir='karoryfer.bear-sax', repo='sfzinstruments/karoryfer.bear-sax', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Bear Sax'),
    'squid': dict(dir='karoryfer.squidpipes', repo='sfzinstruments/karoryfer.squidpipes', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Squidpipes'),
    'cowsynth': dict(dir='karoryfer.cowsynth', repo='sfzinstruments/karoryfer.cowsynth', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Cowsynth'),
    'cosmonaut': dict(dir='karoryfer.caveman-cosmonaut', repo='sfzinstruments/karoryfer.caveman-cosmonaut', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Caveman Cosmonaut'),
    'steeldrum': dict(dir='jlearman.SteelDrum', repo='sfzinstruments/jlearman.SteelDrum', license='Unlicense', licenseFile='LICENSE', credit='jSteelDrum (jlearman)'),
    'sneakybass': dict(dir='karoryfer.sneakybass', repo='sfzinstruments/karoryfer.sneakybass', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Sneakybass'),
    'meatbass': dict(dir='karoryfer.meatbass', repo='sfzinstruments/karoryfer.meatbass', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Meatbass'),
    'ergo': dict(dir='karoryfer.ergo', repo='sfzinstruments/karoryfer.ergo', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Lecolds — Ergo electric upright bass'),
    'fashionbass': dict(dir='karoryfer.fashionbass', repo='sfzinstruments/karoryfer.fashionbass', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Fashionbass'),
    'swagbass': dict(dir='karoryfer.swagbass', repo='sfzinstruments/karoryfer.swagbass', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Swagbass'),
    'growlybass': dict(dir='karoryfer.growlybass', repo='sfzinstruments/karoryfer.growlybass', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Growlybass'),
    'pastabass': dict(dir='karoryfer.pastabass', repo='sfzinstruments/karoryfer.pastabass', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Pastabass'),
    'biglittlebass': dict(dir='karoryfer.big-little-bass', repo='sfzinstruments/karoryfer.big-little-bass', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Big Little Bass'),
    'blueblack': dict(dir='karoryfer.black-and-blue-basses', repo='sfzinstruments/karoryfer.black-and-blue-basses', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Black and Blue Basses'),
    'greenblack': dict(dir='karoryfer.black-and-green-guitars', repo='sfzinstruments/karoryfer.black-and-green-guitars', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Black and Green Guitars'),
    'shiny': dict(dir='karoryfer.shinyguitar', repo='sfzinstruments/karoryfer.shinyguitar', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Shinyguitar'),
    'emily': dict(dir='karoryfer.emilyguitar', repo='sfzinstruments/karoryfer.emilyguitar', license='CC0-1.0', licenseFile='LICENSE', credit='Karoryfer Samples — Emily guitar (D. Smolken)'),
    'ganjo': dict(dir='ganjo', repo='sfzinstruments/ganjo', license='CC0-1.0', licenseFile='LICENSE.md', credit='itsclipping — Ganjo guitar banjo'),
    'virtuosity': dict(dir='virtuosity_drums', repo='sfzinstruments/virtuosity_drums', license='CC0-1.0', licenseFile='LICENSE',
                       credit='Virtuosity Drums (Austin McMahon, Virtuosity Musical Instruments, Boston)'),
    'drs': dict(dir='DrumGizmo.DRSKit', repo='sfzinstruments/DrumGizmo.DRSKit', license='CC-BY-4.0', licenseFile='LICENSE',
                credit='DRSKit — DrumGizmo team, Jes Eiler (DRSDrums), Lars Muldjord, Bent Bisballe Nyeng; SFZ by kinwie'),
    'muldjord': dict(dir='DrumGizmo.MuldjordKit', repo='sfzinstruments/DrumGizmo.MuldjordKit', license='CC-BY-4.0', licenseFile='LICENSE',
                     credit='MuldjordKit — Lars Muldjord, DrumGizmo team; SFZ by kinwie'),
    'vcsl': dict(dir='VCSL', repo='sgossner/VCSL', license='CC0-1.0', licenseFile='LICENSE', credit='Versilian Community Sample Library (Versilian Studios)'),
    'vsco': dict(dir='VSCO-2-CE', repo='sgossner/VSCO-2-CE', license='CC0-1.0', licenseFile='LICENSE', credit='Versilian Studios Chamber Orchestra 2 Community Edition'),
    'unruly': dict(dir='karoryfer.unruly-drums', repo='sfzinstruments/karoryfer.unruly-drums', license='CC0-1.0', licenseFile='LICENSE',
                   credit='Karoryfer Samples — Unruly Drums'),
}

RECIPES = []


def recipe(fn):
    RECIPES.append({'id': fn.__name__.replace('_', '-'), 'build': fn})
    return fn


def inst(id, name, group, family, kind, gm, character, role, samples, **extra):
    return {'id': id, 'name': name, 'group': group, 'family': family, 'kind': kind, 'gm': gm, 'character': character, 'role': role,
            'samples': samples, **extra}


@recipe
def unruly_sticks(ctx):
    s = 'Samples/'
    hits = {
        'kick': s + 'k20/out/rr1/kick_clean_vl{v}_rr1.flac', 'snare': s + 's14/top/rr1/s14_center_vl{v}_rr1.flac',
        'side-stick': s + 's14/top/rr1/s14_sstick_vl{v}_rr1.flac', 'low-tom': s + 's22/top/rr1/s22_tom_clean_vl{v}_rr1.flac',
        'mid-tom': s + 's14/top/rr1/s14_tom_clean_vl{v}_rr1.flac', 'high-tom': s + 's13/top/rr1/s13_tom_clean_vl{v}_rr1.flac',
        'hi-hat-closed': s + 'h14/cl/rr1/hh_closed_tip_vl{v}_rr1.flac', 'hi-hat-pedal': s + 'h14/cl/rr1/hh_footchik_vl{v}_rr1.flac',
        'hi-hat-open': s + 'h14/cl/rr1/hh_open_tip_vl{v}_rr1.flac', 'crash': s + 'c16/cl/rr1/cr_edge_vl{v}_rr1.flac',
        'ride': s + 'r20/cl/rr1/ride_bow_vl{v}_rr1.flac', 'ride-bell': s + 'r20/cl/rr1/ride_bell_vl{v}_rr1.flac',
    }
    return inst('unruly-sticks', 'Studio Kit — Sticks', 'drum-kit', 'drums', 'drum', {'kit': True}, 'tight modern studio kit, dry', 'rhythm',
                drum_files(ctx, 'unruly', hits, vel=(3, 8)))


@recipe
def unruly_brushes(ctx):
    s = 'Samples/'
    hits = {
        'kick': s + 'k20/out/rr1/kick_dirty_vl{v}_rr1.flac', 'snare': s + 's14/top/rr1/s14_b_center_vl{v}_rr1.flac',
        'side-stick': s + 's13/top/rr1/s13_sstick_vl{v}_rr1.flac', 'low-tom': s + 's22/top/rr1/s22_tom_clean_edge_vl{v}_rr1.flac',
        'mid-tom': s + 's13/top/rr1/s13_b_center_vl{v}_rr1.flac', 'hi-hat-closed': s + 'h14/cl/rr1/hh_closed_brush_vl{v}_rr1.flac',
        'hi-hat-pedal': s + 'h14/cl/rr1/hh_footspl_vl{v}_rr1.flac', 'hi-hat-open': s + 'h14/cl/rr1/hh_open_brush_vl{v}_rr1.flac',
        'crash': s + 'c16/cl/rr1/cr_brush_vl{v}_rr1.flac', 'ride': s + 'r20/cl/rr1/ride_brush_vl{v}_rr1.flac',
    }
    return inst('unruly-brushes', 'Jazz Kit — Brushes', 'drum-kit', 'drums', 'drum', {'kit': True}, 'soft brush kit, jazz and ballad', 'rhythm',
                drum_files(ctx, 'unruly', hits, vel=(3, 7)))


@recipe
def unruly_piccolo(ctx):
    s = 'Samples/'
    hits = {
        'kick': s + 'k20/out/rr1/kick_dirtiest_vl{v}_rr1.flac', 'snare': s + 's13/top/rr1/s13_center_vl{v}_rr1.flac',
        'side-stick': s + 's22/top/rr1/s22_sstick_vl{v}_rr1.flac', 'low-tom': s + 's22/top/rr1/s22_tom_clean_vl{v}_rr1.flac',
        'hi-hat-closed': s + 'h14/cl/rr1/hh_tight_shank_vl{v}_rr1.flac', 'hi-hat-open': s + 'h14/cl/rr1/hh_loose_tip_vl{v}_rr1.flac',
        'crash': s + 'c16/cl/rr1/cr_bow_vl{v}_rr1.flac', 'ride': s + 'r20/cl/rr1/ride_edge_vl{v}_rr1.flac',
    }
    return inst('unruly-piccolo', 'Tight Kit — Piccolo Snare', 'drum-kit', 'drums', 'drum', {'kit': True}, 'dirty close kick, high piccolo snare, funk and pop', 'rhythm',
                drum_files(ctx, 'unruly', hits, vel=(3, 8)))


@recipe
def virtuosity_jazz(ctx):
    m = 'Samples/mid/'
    hits = {
        'kick': m + 'kick/mid_kick_snon_vl{v}_rr1.flac', 'snare': (m + 'snare/mid_snare_center_vl{v}.flac', (12, 30)),
        'side-stick': (m + 'snare/mid_snare_crossstick_vl{v}_rr1.flac', (3, 7)), 'low-tom': m + 'ltom/mid_ltom_center_vl{v}_rr1.flac',
        'high-tom': m + 'htom/mid_htom_center_vl{v}_rr1.flac', 'hi-hat-closed': m + 'hh/mid_hh_closed_vl{v}_rr1.flac',
        'hi-hat-pedal': m + 'hh/mid_hh_pedal_vl{v}_rr1.flac', 'hi-hat-open': m + 'hh/mid_hh_open_vl{v}_rr1.flac',
        'splash': m + 'hh/mid_hh_splash_rr1.flac', 'crash': m + 'crash/mid_crash_crash_vl{v}_rr1.flac',
        'ride': m + 'ride/mid_ride_ride_vl{v}_rr1.flac', 'ride-bell': m + 'ride/mid_ride_bell_vl{v}_rr1.flac',
    }
    return inst('virtuosity-jazz', 'Jazz Club Kit', 'drum-kit', 'drums', 'drum', {'kit': True}, 'live jazz club kit, warm and roomy', 'rhythm',
                drum_files(ctx, 'virtuosity', hits, vel=(2, 4)))


OH = {'OHL': 0.55, 'OHR': 0.55}


@recipe
def drs_rock(ctx):
    d = 'DrumGizmo/DRSKit/Samples/'
    specs = []
    for hit, folder, close in (('kick', 'Kdrum_with_contact', 'Kdrum_front'), ('snare', 'Snare', 'Snare_top'), ('side-stick', 'Snare_rim', 'Snare_top'),
                               ('hi-hat-closed', 'Hihat_closed', 'Hihat'), ('hi-hat-open', 'Hihat_open', 'Hihat'),
                               ('hi-hat-pedal', 'Hihat_foot', 'Hihat'), ('high-tom', 'Tom1', 'Tom1'), ('mid-tom', 'Tom2', 'Tom2'),
                               ('low-tom', 'Tom3', 'Tom3'), ('crash', 'Crash_left_tip', 'Hihat'), ('ride', 'Ride_tip', 'Ride'),
                               ('ride-bell', 'Ride_tip_bell', 'Ride')):
        mics = {close: 1.0, **OH} if hit not in ('crash', 'ride', 'ride-bell') else {**OH, **({close: 0.4} if hit != 'crash' else {})}
        if hit == 'snare':
            mics['Snare_bottom'] = 0.25
        specs += mic_hit(ctx, 'drs', d + folder, hit, mics, name=folder)
    return inst('drs-rock', 'Rock Kit — DRS Studio', 'drum-kit', 'drums', 'drum', {'kit': True}, 'big open studio rock kit, close mics plus overheads', 'rhythm', specs)


@recipe
def muldjord_hard(ctx):
    d = 'DrumGizmo/MuldjordKit/Samples/'
    specs = []
    for hit, folder, close in (('kick', 'KdrumL', 'KdrumL'), ('snare', 'Snare', 'Snare_top'), ('hi-hat-closed', 'HihatClosed', 'Hihat'),
                               ('hi-hat-open', 'HihatOpen', 'Hihat'), ('high-tom', 'Tom1', 'Tom1'), ('mid-tom', 'Tom2', 'Tom2'),
                               ('low-tom', 'Tom3', 'Tom3'), ('crash', 'CrashL', None), ('china', 'China', None),
                               ('ride', 'RideL', 'RideL'), ('ride-bell', 'RideLBell', 'RideL')):
        mics = {close: 1.0, **OH} if close else dict(OH)
        if hit == 'ride' or hit == 'ride-bell':
            mics = {'RideL': 0.4, **OH}
        if hit == 'snare':
            mics['Snare_bottom'] = 0.25
        specs += mic_hit(ctx, 'muldjord', d + folder, hit, mics, name=folder)
    return inst('muldjord-hard', 'Hard Rock Kit — Muldjord', 'drum-kit', 'drums', 'drum', {'kit': True}, 'Tama Superstar kit with china cymbal, punchy and dry', 'rhythm', specs)


@recipe
def orchestral_kit(ctx):
    v = 'Idiophones/Struck Idiophones/'
    m = 'Membranophones/Struck Membranophones/'
    hits = {
        'kick': [m + 'Bass Drum 1/BDrumNew_hit_v3_rr1_Sum', m + 'Bass Drum 1/BDrumNew_hit_v7_rr1_Sum'],
        'snare': [m + 'Legacy Snares/drum3_marching/.*snare3_p_rr1.*', m + 'Legacy Snares/drum3_marching/.*snare3_fff_rr1.*'],
        'low-tom': m + 'Legacy Toms/tenor_lower/.*f_rr1', 'high-tom': m + 'Legacy Toms/tenor_higher/tenorH_f_rr1',
        'hi-hat-closed': [v + 'Hi-Hat Cymbal/HiHat_HitC_v1_rr1', v + 'Hi-Hat Cymbal/HiHat_HitC_v4_rr1'], 'hi-hat-open': v + 'Hi-Hat Cymbal/HiHat_HitO_rr1',
        'hi-hat-pedal': v + 'Hi-Hat Cymbal/HiHat_Close_rr1', 'crash': [v + 'Clash Cymbals 1/cymbal_crash1_mf1', v + 'Clash Cymbals 1/cymbal_crash1_ff2'],
        'hand-clap': v + 'Claps/Clap_rr1', 'tambourine': v + 'Tambourine 1/Tamb1_Hit_v2_rr1',
    }
    return inst('orchestral-kit', 'Marching & Orchestral Kit', 'drum-kit', 'drums', 'drum', {'kit': True}, 'marching snare, concert bass drum and clash cymbals', 'rhythm',
                hit_files(ctx, 'vcsl', hits))


NOISE = ('noise', 'release', 'scrape', '/rel/', 'fb/', 'fake_', 'rel_')


def sfz_inst(ctx, id, name, group, family, gm, character, role, key, sfz, *, include=(), exclude=NOISE, extra=None, **kw):
    """Instrument from one SFZ: regions whose path contains any `include` text (when given) and none of `exclude`."""
    def accept(item):
        path = item['path'].lower()
        return (not include or any(t in path for t in include)) and not any(t in path for t in exclude)
    return inst(id, name, group, family, 'pitched', gm, character, role, pitched(ctx, key, sfz, accept=accept, **kw), **(extra or {}))


# --- Bass -----------------------------------------------------------------------------------------------------------------------------
@recipe
def ergo_pizz_bass(ctx):
    return sfz_inst(ctx, 'ergo-pizz-bass', 'Electric Upright Bass — Pizzicato', 'bass', 'bass', [32], 'round electric upright, warm', 'bass-line',
                    'ergo', 'ergo_pizz.sfz', vel=(40, 100), gap=4, seconds=2.6, fade=0.5, extra={'release': 0.3})


@recipe
def ergo_arco_bass(ctx):
    return sfz_inst(ctx, 'ergo-arco-bass', 'Electric Upright Bass — Bowed', 'bass', 'bass', [32], 'bowed upright, sustained pedal tones', 'bass-line',
                    'ergo', 'ergo_arco.sfz', vel=(40, 100), gap=4, seconds=3.6, fade=0.7, extra={'sustain': 'held', 'attack': 0.03, 'release': 0.35})


@recipe
def fashion_bass(ctx):
    return sfz_inst(ctx, 'fashion-bass', 'Roundwound Bass — Fashion', 'bass', 'bass', [33], 'bright roundwound finger bass', 'bass-line',
                    'fashionbass', 'fashionbass_clean.sfz', vel=(40, 100), gap=4, seconds=2.6, fade=0.5, low=0, high=72)


@recipe
def swag_bass(ctx):
    return sfz_inst(ctx, 'swag-bass', 'Studio Finger Bass — Swag', 'bass', 'bass', [33], 'full, even finger bass for pop', 'bass-line',
                    'swagbass', 'swagbass_clean.sfz', vel=(40, 100), gap=4, seconds=2.6, fade=0.5, high=72)


@recipe
def growly_jazz_bass(ctx):
    return sfz_inst(ctx, 'growly-jazz-bass', 'Jazz Bass — Growly', 'bass', 'bass', [33], 'bridge-pickup jazz bass, growl and bite', 'bass-line',
                    'growlybass', 'growlybass_clean.sfz', vel=(45, 100), gap=4, seconds=2.6, fade=0.5)


@recipe
def pasta_bass_vi(ctx):
    return sfz_inst(ctx, 'pasta-bass-vi', 'Bass VI Baritone Bass', 'bass', 'bass', [34], 'short-scale baritone, twangy pick-style', 'bass-line',
                    'pastabass', 'combo_platter.sfz', vel=(40, 108), gap=4, seconds=2.4, fade=0.45)


@recipe
def big_little_bass(ctx):
    return sfz_inst(ctx, 'big-little-bass', 'Hollowbody Bass — Ukulele-Scale', 'bass', 'bass', [32], 'plucky hollowbody, short and woody', 'bass-line',
                    'biglittlebass', 'Programs/01-big_little_pluck.sfz', vel=(40, 100), gap=4, seconds=2.4, fade=0.45)


@recipe
def baby_blue_bass(ctx):
    return sfz_inst(ctx, 'baby-blue-bass', 'Vintage Bass — Baby Blue', 'bass', 'bass', [33], 'warm vintage bass, round attack', 'bass-line',
                    'blueblack', 'Programs/04-babyblue_warm.sfz', vel=(64,), gap=4, seconds=2.6, fade=0.5)


@recipe
def dark_black_ghost_bass(ctx):
    return sfz_inst(ctx, 'dark-black-ghost-bass', 'Muted Ghost Bass', 'bass', 'bass', [35], 'soft palm-damped ghost notes, deep', 'bass-line',
                    'blueblack', 'Programs/07-darkblack_ghost.sfz', vel=(40, 100), gap=4, seconds=1.6, fade=0.3)


@recipe
def sneaky_upright_pluck(ctx):
    return sfz_inst(ctx, 'sneaky-upright-pluck', 'Upright Bass — Quiet Pizzicato', 'bass', 'bass', [32], 'acoustic upright double bass, soft late-night pluck', 'bass-line',
                    'sneakybass', 'Programs/02-sneakybass_pluck.sfz', include=('pluck/',), vel=(64,), gap=3, seconds=2.4, fade=0.4)


@recipe
def sneaky_upright_mute(ctx):
    return sfz_inst(ctx, 'sneaky-upright-mute', 'Upright Bass — Muted', 'bass', 'bass', [32], 'damped upright, dry walking line', 'bass-line',
                    'sneakybass', 'Programs/04-sneakybass_mute.sfz', vel=(64,), gap=3, seconds=1.8, fade=0.35)


@recipe
def meat_upright_pizz(ctx):
    return sfz_inst(ctx, 'meat-upright-pizz', 'Upright Bass — Jazz Pizzicato', 'bass', 'bass', [32], 'full pizzicato double bass, swing', 'bass-line',
                    'meatbass', 'Programs/04_pizz.sfz', vel=(40, 108), gap=3, seconds=2.6, fade=0.5)


# --- Guitars --------------------------------------------------------------------------------------------------------------------------
@recipe
def emily_clean_guitar(ctx):
    return sfz_inst(ctx, 'emily-clean-guitar', 'Clean Electric Guitar — Emily', 'electric-guitar-clean', 'electric-guitar', [27], 'bright, clean single-coil style', 'comping',
                    'emily', 'emily_clean.sfz', vel=(40, 100), gap=3, seconds=2.8, fade=0.5)


@recipe
def green_twang_guitar(ctx):
    return sfz_inst(ctx, 'green-twang-guitar', 'Clean Electric Guitar — Green Twang', 'electric-guitar-clean', 'electric-guitar', [27, 28], 'chimey twang, sustaining', 'comping',
                    'greenblack', 'Programs/04-green_twang.sfz', include=('/ord/',), vel=(40, 100), gap=3, seconds=3.0, fade=0.5)


@recipe
def black_twang_guitar(ctx):
    return sfz_inst(ctx, 'black-twang-guitar', 'Electric Guitar — Black Humbucker', 'electric-guitar-clean', 'electric-guitar', [26, 27], 'thicker humbucker tone, jazz and rock', 'comping',
                    'greenblack', 'Programs/07-black_twang.sfz', include=('/ord/',), vel=(40, 100), gap=3, seconds=3.0, fade=0.5)


@recipe
def black_staccato_guitar(ctx):
    return sfz_inst(ctx, 'black-staccato-guitar', 'Electric Guitar — Black Staccato', 'electric-guitar-clean', 'electric-guitar', [28], 'short, palm-damped chops for funk', 'comping',
                    'greenblack', 'Programs/08-black_staccato.sfz', vel=(64,), gap=3, seconds=1.0, fade=0.2)


@recipe
def black_bridge_guitar(ctx):
    return sfz_inst(ctx, 'black-bridge-guitar', 'Electric Guitar — Behind the Bridge', 'electric-guitar-clean', 'electric-guitar', [], 'percussive plucks behind the bridge, effect texture', 'texture',
                    'greenblack', 'Programs/09-black_behind_the_bridge.sfz', vel=(64,), gap=3, seconds=1.8, fade=0.35)


@recipe
def shiny_acoustic_guitar(ctx):
    return sfz_inst(ctx, 'shiny-acoustic-guitar', 'Steel-String Acoustic Guitar — Shiny', 'steel-guitar', 'acoustic-guitar', [25], 'bright strummed-style steel string', 'comping',
                    'shiny', 'Programs/acoustic.sfz', default_path='../Samples/', vel=(45, 100), gap=3, seconds=3.0, fade=0.5)


@recipe
def ganjo_banjo_guitar(ctx):
    return sfz_inst(ctx, 'ganjo-banjo-guitar', 'Guitar Banjo — Ganjo', 'steel-guitar', 'acoustic-guitar', [105], 'six-string banjo, bright and snappy', 'comping',
                    'ganjo', 'ganjo.sfz', vel=(64,), gap=3, seconds=2.0, fade=0.4)


VC = 'Chordophones/Zithers/'


def vcsl_notes(id, name, group, family, gm, character, role, folder, *, key='vcsl', extra=None, **kw):
    kw.pop('tune', None)

    def build(ctx):
        return inst(id, name, group, family, 'pitched', gm, character, role, note_files(ctx, key, folder, **kw), **(extra or {}))
    build.__name__ = id.replace('-', '_')
    return recipe(build)


# --- Acoustic piano --------------------------------------------------------------------------------------------------------------------
@recipe
def osiris_grand(ctx):
    return sfz_inst(ctx, 'osiris-grand', 'Concert Grand — Osiris', 'acoustic-piano', 'piano', [0, 1], 'natural concert grand, wide dynamics', 'comping',
                    'osiris', 'Programs/01-natural.sfz', include=('uc/',), exclude=('noisy', 'sus', 'pedal', 'rel'), vel=(40, 100), gap=4, seconds=4.0, fade=0.9,
                    extra={'sustain': 'decaying', 'rms': -22})


@recipe
def scary_piano(ctx):
    return sfz_inst(ctx, 'scary-piano', 'Prepared Piano — Dark', 'acoustic-piano', 'piano', [], 'processed, dark, cinematic texture', 'texture',
                    'scary', 'Programs/Scarypiano.sfz', include=('piano loud', 'piano soft'), vel=(30, 100), gap=5, seconds=4.0, fade=0.8)


vcsl_notes('steinway-b-grand', 'Steinway B Grand — Close', 'acoustic-piano', 'piano', [0], 'warm close-miked Steinway B', 'comping',
           VC + 'Grand Piano, Steinway B/Sus/', pattern=r'_Close_', layers=[r'_vl2_', r'_vl4_'], gap=4, seconds=4.0, fade=0.9, middle_c=4)
vcsl_notes('yamaha-upright', 'Studio Upright — Yamaha', 'acoustic-piano', 'piano', [0], 'close, intimate upright, pop and singer-songwriter', 'comping',
           VC + 'Upright Piano, Yamaha/Sustains/', layers=[r'_vl1_', r'_vl3_'], gap=4, seconds=4.5, fade=0.9, middle_c=4)
vcsl_notes('knight-upright', 'Honky Upright — Knight', 'acoustic-piano', 'piano', [3], 'lively, slightly bright upright', 'comping',
           VC + 'Upright Piano, Knight/Sustains/', layers=[r'_vl1_', r'_vl3_'], gap=4, seconds=4.5, fade=0.9, middle_c=4)


# --- Electric piano and keys -----------------------------------------------------------------------------------------------------------
@recipe
def cp80_grand(ctx):
    return sfz_inst(ctx, 'cp80-electric-grand', 'Electric Grand — CP80', 'electric-piano', 'electric-piano', [2], 'Yamaha CP80, bright and percussive', 'comping',
                    'greg', 'CP80/CP80.sfz', vel=(35, 100), gap=4, seconds=4.0, fade=0.8)


@recipe
def pianet_t(ctx):
    return sfz_inst(ctx, 'pianet-t', 'Reed Electric Piano — Pianet T', 'electric-piano', 'electric-piano', [4], 'Hohner Pianet, plucky reed tone', 'comping',
                    'greg', 'Pianet T/Pianet T.sfz', vel=(40, 100), gap=3, seconds=2.6, fade=0.5)


@recipe
def wurlitzer_ep200(ctx):
    return sfz_inst(ctx, 'wurlitzer-ep200', 'Wurlitzer EP200', 'electric-piano', 'electric-piano', [4, 5], 'reedy Wurlitzer, soul and pop', 'comping',
                    'greg', 'Wurlitzer EP200/Wurlitzer EP200.sfz', vel=(40, 100), gap=3, seconds=3.2, fade=0.6)


vcsl_notes('tx81z-fm-piano', 'FM Electric Piano — TX81Z', 'electric-piano', 'electric-piano', [5], 'glassy 80s FM tine piano', 'comping',
           'Electrophones/TX81Z/FM Piano/', layers=[r'_vl1', r'_vl3'], gap=4, seconds=3.4, fade=0.6, middle_c=4)
vcsl_notes('tx81z-clavisynth', 'Clavisynth — TX81Z', 'electric-piano', 'electric-piano', [7], 'FM clavinet-like funk keys', 'comping',
           'Electrophones/TX81Z/Clavisynth/', layers=[r'_vl1', r'_vl3'], gap=4, seconds=2.4, fade=0.4, middle_c=4)
vcsl_notes('french-harpsichord', 'Harpsichord — French', 'electric-piano', 'electric-piano', [6], 'plucked baroque harpsichord', 'comping',
           VC + 'Harpsichord, French/Sustains/', pattern=r'rr1', gap=4, seconds=2.6, fade=0.5, middle_c=4)
vcsl_notes('flemish-harpsichord', 'Harpsichord — Flemish', 'electric-piano', 'electric-piano', [6], 'brighter harpsichord, upper register stop', 'comping',
           VC + 'Harpsichord, Flemish/Sustains/Low/', pattern=r'rr1', gap=4, seconds=2.6, fade=0.5, middle_c=4)


# --- Organ and free-reed ---------------------------------------------------------------------------------------------------------------
AE = 'Aerophones/Edge-blown Aerophones/'
vcsl_notes('renaissance-organ-8', "Chamber Organ 8'", 'organ', 'organ', [19, 20], 'soft flue organ, single 8-foot rank', 'pad',
           AE + "Renaissance Organ/8'/", gap=5, seconds=4.5, fade=0.9, middle_c=4, extra={'sustain': 'held'})
vcsl_notes('renaissance-organ-4', "Chamber Organ 4'", 'organ', 'organ', [19], 'bright octave flute rank', 'pad',
           AE + "Renaissance Organ/4'/", gap=5, seconds=4.5, fade=0.9, middle_c=4, extra={'sustain': 'held'})
vcsl_notes('renaissance-organ-full', 'Chamber Organ Full', 'organ', 'organ', [19, 20], 'full-ensemble renaissance organ', 'pad',
           AE + 'Renaissance Organ/Full/', gap=5, seconds=4.5, fade=0.9, middle_c=4, extra={'sustain': 'held'})
vcsl_notes('pipe-organ-loud', 'Pipe Organ — Full', 'organ', 'organ', [19], 'church pipe organ, principal chorus', 'pad',
           AE + 'Pipe Organ/Loud/', gap=5, seconds=4.8, fade=1.0, middle_c=4, extra={'sustain': 'held'})
vcsl_notes('pipe-organ-quiet', 'Pipe Organ — Soft', 'organ', 'organ', [19], 'quiet stops, flute and string rank', 'pad',
           AE + 'Pipe Organ/Quiet/', gap=5, seconds=4.8, fade=1.0, middle_c=4, extra={'sustain': 'held'})
vcsl_notes('hohner-super64-harmonica', 'Chromatic Harmonica — Super 64', 'organ', 'organ', [22], 'chromatic harmonica, sweet and breathy', 'lead',
           'Aerophones/Free Aerophones/Harmonica-Hohner-Super64/Sustains/Normal/', gap=4, seconds=3.4, fade=0.6, middle_c=4, extra={'sustain': 'held'})
vcsl_notes('hohner-special20-harmonica', 'Blues Harmonica — Special 20', 'organ', 'organ', [22], 'diatonic harp in F, bluesy', 'lead',
           'Aerophones/Free Aerophones/Harmonica-Hohner-Special20-F/Sustains/Normal/', gap=4, seconds=3.4, fade=0.6, middle_c=4, extra={'sustain': 'held'})


# --- Strings ---------------------------------------------------------------------------------------------------------------------------
S = 'Strings/'
for _id, _name, _gm, _chr, _folder, _kw in (
    ('violin-section-vib', 'Violin Section — Vibrato', [40, 48, 49], 'warm section violins, ensemble sustain', S + 'Violin Section/susVib/', dict(layers=[r'_v1', r'_v2'])),
    ('violin-section-pizz', 'Violin Section — Pizzicato', [45], 'plucked section violins', S + 'Violin Section/Pizz/', dict(pattern=r'rr1', layers=[r'_v1_', r'_v2_'], seconds=1.8, fade=0.35)),
    ('violin-section-trem', 'Violin Section — Tremolo', [44], 'tense shimmering tremolo', S + 'Violin Section/Trem/', dict(layers=[r'_v1', r'_v2'])),
    ('cello-section-vib', 'Cello Section — Vibrato', [42, 48], 'rich cello section', S + 'Cello Section/susvib/', dict(layers=[r'_v1_', r'_v3_'])),
    ('cello-section-pizz', 'Cello Section — Pizzicato', [45], 'low plucked cellos', S + 'Cello Section/pizzT/', dict(pattern=r'RR1', layers=[r'_v1_', r'_v2_'], seconds=1.8, fade=0.35)),
    ('solo-violin-vib', 'Solo Violin — Vibrato', [40], 'expressive solo violin', S + 'Solo Violin/Arco Vib/', dict(layers=[r'_p\.', r'_f\.'])),
    ('solo-contrabass-vib', 'Solo Double Bass — Bowed', [43], 'deep bowed double bass', S + 'Solo Contrabass/SusVib/', dict(pattern=r'rr1', layers=[r'_v1_', r'_v3_'])),
    ('concert-harp', 'Concert Harp', [46], 'glassy plucked concert harp', 'Chordophones/Composite Chordophones/Concert Harp/', dict(layers=[r'_mf1', r'_f1'], seconds=3.6, fade=0.7)),
):
    _key = 'vsco' if _folder.startswith('Strings') else 'vcsl'
    vcsl_notes(_id, _name, 'strings', 'strings', _gm, _chr, 'pad' if 'pizz' not in _id and 'harp' not in _id else 'rhythm', _folder, key=_key,
               **{'gap': 4, 'seconds': 4.4, 'fade': 0.8, 'middle_c': 4, 'channels': 1, **_kw}, extra={'sustain': 'held'} if 'pizz' not in _id and 'harp' not in _id else None)


@recipe
def bigcat_cello_bowed(ctx):
    return sfz_inst(ctx, 'bigcat-cello-bowed', 'Solo Cello — Bowed', 'strings', 'strings', [42], 'intimate solo cello, expressive', 'lead',
                    'cello', 'Programs/01- Bowed (velocity layer).sfz', include=('/sus/',), vel=(40, 100), gap=4, seconds=4.4, fade=0.8, extra={'sustain': 'held'})


@recipe
def bigcat_cello_pizz(ctx):
    return sfz_inst(ctx, 'bigcat-cello-pizz', 'Solo Cello — Pizzicato', 'strings', 'strings', [45], 'plucked solo cello', 'rhythm',
                    'cello', 'Programs/03- Plucked.sfz', include=('pizzcato',), vel=(64,), gap=4, seconds=2.0, fade=0.4)


@recipe
def cyborg_blackheart(ctx):
    return sfz_inst(ctx, 'cyborg-blackheart-strings', 'Synth Strings — Blackheart', 'strings', 'strings', [50, 51], 'bowed-string oscillator, analog string-synth pad', 'pad',
                    'cyborgs', 'Programs/Blackheart.sfz', exclude=NOISE + ('singlecycle', 'noise'), vel=(64,), gap=4, seconds=4.4, fade=0.9, extra={'sustain': 'held'})


@recipe
def cyborg_zinc(ctx):
    return sfz_inst(ctx, 'cyborg-zinc-strings', 'Synth Strings — Zinc', 'strings', 'strings', [50, 51], 'brighter bowed oscillator ensemble', 'pad',
                    'cyborgs', 'Programs/Zinc.sfz', include=('zinc/full',), vel=(64,), gap=4, seconds=4.4, fade=0.9, extra={'sustain': 'held'})


# --- Brass -----------------------------------------------------------------------------------------------------------------------------
B = 'Brass/'
for _id, _name, _gm, _chr, _folder, _kw in (
    ('french-horn-sus', 'French Horn — Sustained', [60, 69], 'warm round horn', B + 'F Horn/sus/', dict(layers=[r'_v1_', r'_v3_'])),
    ('french-horn-muted', 'French Horn — Muted', [60], 'stopped, distant horn', B + 'F Horn/mute/', dict(layers=[r'_v1_', r'_v2_'])),
    ('tenor-trombone-sus', 'Tenor Trombone — Sustained', [57], 'smooth tenor trombone', B + 'Tenor Trombone/sus/', dict(layers=[r'_v1_', r'_v2_'])),
    ('tenor-trombone-vib', 'Tenor Trombone — Vibrato', [57], 'soloistic trombone with vibrato', B + 'Tenor Trombone/vib/', dict()),
    ('tuba-sus', 'Tuba — Sustained', [58], 'deep orchestral tuba', B + 'Tuba/sus/', dict(layers=[r'_v1_', r'_v3_'])),
    ('trumpet-vib', 'Trumpet — Vibrato', [56], 'bright solo trumpet with vibrato', B + 'Trumpet/susvib/', dict(layers=[r'_v1_', r'_v2_'])),
    ('trumpet-harmon', 'Trumpet — Harmon Mute', [59], 'cool Harmon-muted trumpet', B + 'Trumpet/harmonM-sus/', dict(layers=[r'_v1_', r'_v3_'])),
    ('trumpet-straight-mute', 'Trumpet — Straight Mute', [59], 'dry straight-muted trumpet', B + 'Trumpet/straightM-sus/', dict(layers=[r'_v1_', r'_v3_'])),
    ('vintage-trombone', 'Vintage Trombone', [57], 'older darker trombone recording', B + 'OldTrombone/Sustain/', dict(pattern=r'_1\.', layers=[r'_v1_', r'_v3_'])),
):
    vcsl_notes(_id, _name, 'brass', 'brass', _gm, _chr, 'lead' if 'trumpet' in _id or 'vib' in _id else 'pad', _folder, key='vsco',
               **{'gap': 4, 'seconds': 3.8, 'fade': 0.7, 'middle_c': 4, **_kw}, extra={'sustain': 'held'})


@recipe
def war_tuba(ctx):
    return sfz_inst(ctx, 'war-tuba-solo', 'Solo Tuba — Karoryfer', 'brass', 'brass', [58], 'raw, breathy solo tuba, bass-brass for polka and marches', 'bass-line',
                    'tuba', 'Programs/2-solo-poly.sfz', vel=(30, 80), gap=4, seconds=3.6, fade=0.7, extra={'sustain': 'held'})


# --- Saxophone -------------------------------------------------------------------------------------------------------------------------
@recipe
def weresax_alto(ctx):
    return sfz_inst(ctx, 'weresax-alto', 'Alto Saxophone — Weresax', 'saxophone', 'woodwind', [65], 'bright alto sax, pop and funk', 'lead',
                    'weresax', 'Programs/Sax.sfz', include=('alto/',), vel=(40, 100), gap=3, seconds=3.2, fade=0.6, extra={'sustain': 'held'})


@recipe
def bear_baritone_sax(ctx):
    return sfz_inst(ctx, 'bear-baritone-sax', 'Baritone Saxophone — 1926 Conn', 'saxophone', 'woodwind', [67], 'vintage baritone sax, honking and low', 'lead',
                    'bearsax', 'Programs/2-solo-poly.sfz', vel=(40, 88), gap=3, seconds=3.2, fade=0.6, extra={'sustain': 'held'})


vcsl_notes('saxello-soprano', 'Soprano Saxello', 'saxophone', 'woodwind', [64], 'soprano saxello, reedy and airy', 'lead',
           'Aerophones/Reed Aerophones/Saxello/Non-Vibrato/', pattern=r'vl3', gap=3, seconds=3.2, fade=0.6, middle_c=4, extra={'sustain': 'held'})
vcsl_notes('saxello-vibrato', 'Soprano Saxello — Vibrato', 'saxophone', 'woodwind', [64], 'soprano saxello with vibrato, ballads', 'lead',
           'Aerophones/Reed Aerophones/Saxello/Vibrato/', gap=3, seconds=3.2, fade=0.6, middle_c=4, extra={'sustain': 'held'})


# --- Woodwind --------------------------------------------------------------------------------------------------------------------------
W = 'Woodwinds/'
for _id, _name, _gm, _chr, _folder, _kw in (
    ('flute-expressive', 'Flute — Expressive Vibrato', [73], 'airy solo flute with vibrato', W + 'Flute/expvib/', dict()),
    ('flute-straight', 'Flute — Straight Tone', [73], 'pure straight-tone flute', W + 'Flute/susNV/', dict()),
    ('clarinet-sus', 'Clarinet — Sustained', [71], 'woody orchestral clarinet', W + 'Clarinet/susLong/', dict()),
    ('oboe-vib', 'Oboe — Vibrato', [68], 'nasal solo oboe', W + 'Oboe/Vib/', dict()),
    ('bassoon-vib', 'Bassoon — Vibrato', [70], 'reedy low bassoon', W + 'Bassoon/vib/', dict()),
    ('piccolo-sus', 'Piccolo — Sustained', [72], 'piercing high piccolo', W + 'Piccolo/Sus/', dict()),
):
    vcsl_notes(_id, _name, 'woodwind', 'woodwind', _gm, _chr, 'lead', _folder, key='vsco',
               **{'gap': 3, 'seconds': 3.4, 'fade': 0.6, 'middle_c': 4, **_kw}, extra={'sustain': 'held'})
vcsl_notes('soprano-recorder', 'Soprano Recorder', 'woodwind', 'woodwind', [74], 'baroque recorder, soft and pure', 'lead',
           AE + 'Baroque Soprano Recorder/Sustain/', gap=3, seconds=3.2, fade=0.6, middle_c=4, extra={'sustain': 'held'})
vcsl_notes('ocarina', 'Ocarina', 'woodwind', 'woodwind', [79], 'hollow ocarina whistle', 'lead',
           AE + 'Ocarina, Typical/Sustains/Sus/', gap=3, seconds=3.2, fade=0.6, middle_c=4, extra={'sustain': 'held'})


@recipe
def squid_bagpipes(ctx):
    return sfz_inst(ctx, 'squid-bagpipes', 'Bagpipes — Squidpipes', 'woodwind', 'woodwind', [109], 'drone-like reed bagpipes', 'lead',
                    'squid', 'Programs/01-squidpipes.sfz', include=('long_clean',), vel=(64,), gap=3, seconds=3.6, fade=0.7, extra={'sustain': 'held'})


# --- Percussion sets -------------------------------------------------------------------------------------------------------------------
ID = 'Idiophones/Struck Idiophones/'


@recipe
def latin_metals(ctx):
    hits = {
        'high-agogo': ID + 'Agogo Bells/Agogo_High_v2_rr1_Mid', 'low-agogo': ID + 'Agogo Bells/Agogo_Low_v2_rr1_Mid',
        'cowbell': [ID + 'Cowbells/Cowbell2_Normal_v2_rr1', ID + 'Cowbells/Cowbell2_Normal_v3_rr1'], 'mute-triangle': ID + 'Triangles/Triangle3_HitM_v1_rr1',
        'open-triangle': ID + 'Triangles/Triangle3_Hit_v2_rr1', 'vibraslap': ID + 'Vibraslap/Legacy/vibraslap_rr1',
        'bell-tree': ID + 'Bell Tree/Stroke/BellTree_Stroke_3_Mid', 'jingle-bell': ID + 'Sleigh Bells/sleighbell2_hit_loud',
    }
    spec = hit_files(ctx, 'vcsl', hits, seconds={'high-agogo': 1.6, 'low-agogo': 1.8, 'cowbell': 1.2, 'mute-triangle': 0.8, 'open-triangle': 2.6,
                                                  'vibraslap': 1.8, 'bell-tree': 2.6, 'jingle-bell': 1.2})
    spec += hit_files(ctx, 'unruly', {'high-woodblock': r'Samples/wb/cl/rr1/woodblock_hi_vl4_rr1', 'low-woodblock': r'Samples/wb/cl/rr1/woodblock_lo_vl4_rr1'},
                      seconds={'high-woodblock': 0.5, 'low-woodblock': 0.6})
    return inst('latin-metals', 'Latin Bells & Blocks', 'percussion', 'percussion', 'drum', {'kit': False}, 'agogo, cowbell, triangle, woodblocks, bell tree', 'accent', spec)


@recipe
def shakers_and_rubs(ctx):
    hits = {
        'shaker': ID + 'Shaker, Large/LShaker_Hit_rr1_Mid', 'cabasa': ID + 'Cabasa/Cabasa1_Hit_rr1_Mid',
        'maracas': ID + 'Shaker - Legacy/shake1', 'tambourine': ID + 'Tambourine 1/Tamb1_Hit_v1_rr1',
        'castanets': ID + 'Claves/Claves2_Hit_v2_rr1', 'short-guiro': ID + 'Guiro/Guiro_Hit_rr1_Mid', 'long-guiro': ID + 'Guiro/Guiro_Slow_rr2_Mid',
    }
    return inst('shakers-and-rubs', 'Shakers, Guiro & Rattles', 'percussion', 'percussion', 'drum', {'kit': False}, 'quiet time-keeping shakers and scrapers', 'rhythm',
                hit_files(ctx, 'vcsl', hits, seconds={'shaker': 0.6, 'cabasa': 0.5, 'maracas': 0.8, 'tambourine': 0.8, 'castanets': 0.4, 'short-guiro': 0.6, 'long-guiro': 1.4}))


@recipe
def cajon_and_claps(ctx):
    hits = {
        'kick': ID.replace('Idiophones/Struck Idiophones/', 'Idiophones/Struck Idiophones/') + 'Cajon/Cajon_hit1_fff_rr1', 'snare': ID + 'Cajon/Cajon_hit2_f_rr1',
        'side-stick': ID + 'Cajon/Cajon_hit3_f_rr1', 'hand-clap': [ID + 'Claps/SoloClap_vl1', ID + 'Claps/SoloClap_vl4'],
    }
    return inst('cajon-and-claps', 'Cajon & Hand Claps', 'percussion', 'percussion', 'drum', {'kit': True}, 'acoustic cajon with claps, unplugged sessions', 'rhythm',
                hit_files(ctx, 'vcsl', hits))


@recipe
def body_percussion(ctx):
    b = 'Samples/body/'
    hits = {
        'kick': [b + 'stomp_r_vl1_rr1', b + 'stomp_r_vl2_rr1'], 'hand-clap': [b + 'handclap_vl1_rr1', b + 'handclap_vl2_rr1'],
        'low-tom': b + 'bellycenter_r_vl2_rr1', 'mid-tom': b + 'chestside_r_vl2_rr1', 'high-tom': b + 'head_vl2_rr1',
        'side-stick': b + 'fingerclap_vl2_rr1',
    }
    return inst('body-percussion', 'Body Percussion', 'percussion', 'percussion', 'drum', {'kit': True}, 'stomps, claps, chest and belly slaps', 'rhythm',
                hit_files(ctx, 'body', hits))


# --- Chromatic percussion --------------------------------------------------------------------------------------------------------------
for _id, _name, _gm, _chr, _folder, _kw in (
    ('marimba-vcsl', 'Marimba', [12], 'wooden marimba, warm and round', ID + 'Marimba/', dict(pattern=r'_hit_', layers=[r'_soft_', r'_loud_'], gap=3, seconds=2.4, fade=0.4)),
    ('vibraphone-hard', 'Vibraphone — Hard Mallets', [11], 'bright vibes, jazz', ID + 'Vibraphone/Hard Mallets/', dict(layers=[r'_v2_', r'_v3_'], gap=4, seconds=4.0, fade=0.8)),
    ('vibraphone-soft', 'Vibraphone — Soft Mallets', [11], 'mellow vibes, ballads', ID + 'Vibraphone/Soft Mallets/', dict(gap=4, seconds=4.0, fade=0.8)),
    ('xylophone-medium', 'Xylophone', [13], 'dry bright xylophone', ID + 'Xylophone/Medium Mallets/', dict(layers=[r'_pp_', r'_ff_'], gap=4, seconds=1.4, fade=0.3)),
    ('glockenspiel', 'Glockenspiel', [9], 'bright glassy bell-lyre', ID + 'Glockenspiel/', dict(layers=[r'glock_medium', r'glock_loud'], gap=5, seconds=2.4, fade=0.5)),
    ('tubular-bells', 'Tubular Bells', [14], 'church bell chimes', ID + 'Tubular Bells 1/', dict(gap=4, seconds=4.5, fade=1.0, tune=False)),
    ('hand-chimes', 'Hand Chimes', [9, 10], 'soft shimmering chimes, magical', ID + 'Hand Chimes/', dict(gap=4, seconds=3.4, fade=0.7, tune=False)),
    ('kalimba-tanzania', 'Kalimba', [108], 'plucked thumb piano', 'Idiophones/Plucked Idiophones/Kalimba, Tanzania/', dict(gap=4, seconds=2.4, fade=0.5)),
):
    vcsl_notes(_id, _name, 'chromatic-percussion', 'percussion', _gm, _chr, 'lead', _folder, key='vcsl',
               **{'middle_c': 4, 'gap': 4, **_kw}, extra={'tune': _kw.get('tune', True)})


@recipe
def steel_drum(ctx):
    return sfz_inst(ctx, 'steel-drum', 'Steel Drum', 'chromatic-percussion', 'percussion', [114], 'Caribbean steel pan', 'lead',
                    'steeldrum', 'jSteelDrum.sfz', vel=(40, 100), gap=3, seconds=2.6, fade=0.5)


# --- Plucked world and folk (steel / nylon family) -------------------------------------------------------------------------------------
vcsl_notes('strumstick', 'Strumstick', 'steel-guitar', 'acoustic-guitar', [105], 'three-string folk strumstick, drone and pluck', 'comping',
           'Chordophones/Composite Chordophones/Strumstick/Finger/', layers=[r'_vl1_', r'_vl3_'], gap=3, seconds=2.6, fade=0.5, middle_c=4)
vcsl_notes('folk-harp', 'Folk Harp', 'plucked-strings', 'acoustic-guitar', [46], 'soft nylon-like folk harp arpeggios', 'comping',
           'Chordophones/Composite Chordophones/Folk Harp/', gap=4, seconds=3.4, fade=0.7, middle_c=4)
vcsl_notes('dan-tranh', 'Dan Tranh', 'plucked-strings', 'acoustic-guitar', [107], 'Vietnamese zither, plucked and bending', 'comping',
           'Chordophones/Zithers/Dan Tranh/Normal/', gap=4, seconds=3.0, fade=0.6, middle_c=4)


# --- Synth (sampled analogue and bagpipe-oscillator sources) ---------------------------------------------------------------------------
@recipe
def cowsynth_lead(ctx):
    return sfz_inst(ctx, 'cowsynth-lead', 'Bagpipe Synth Lead', 'synth-lead', 'synth', [81, 87], 'reedy, buzzy oscillator lead', 'lead',
                    'cowsynth', 'cowsynth_baggy.sfz', exclude=NOISE + ('fake', 'trill', 'chirp'), vel=(64,), gap=4, seconds=3.2, fade=0.6, extra={'sustain': 'held'})


@recipe
def cowsynth_pad(ctx):
    return sfz_inst(ctx, 'cowsynth-pad', 'Bagpipe Synth Pad', 'synth-pad', 'synth', [89, 91], 'slow, drony oscillator pad', 'pad',
                    'cowsynth', 'cowsynth_lonely_pad.sfz', exclude=NOISE + ('fake', 'trill', 'chirp'), vel=(64,), gap=4, seconds=4.8, fade=1.0, extra={'sustain': 'held'})


@recipe
def ironface_dist_lead(ctx):
    return sfz_inst(ctx, 'ironface-dist-lead', 'Distorted Saw Lead — Ironface', 'overdrive-lead', 'synth', [30, 81], 'distorted bowed-oscillator lead, aggressive', 'lead',
                    'cyborgs', 'Programs/Ironface.sfz', include=('_dist',), exclude=NOISE + ('sc_dist', 'tuned_dist'), vel=(64,), gap=4, seconds=3.4, fade=0.6, extra={'sustain': 'held'})
