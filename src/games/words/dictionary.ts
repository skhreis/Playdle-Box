/**
 * Built-in list of common, family-friendly English words (3–7 letters), used
 * by Word Wheel to decide which words a set of letters can make. Base forms
 * only (no regular plurals or -ed / -ing forms) so every puzzle follows the
 * same rule.
 */

const W3 = `
ace act add ado age ago aid aim air all and ant any ape apt arc are ark arm art ash ask ate awe axe
bad bag ban bar bat bay bed bee beg bet bid big bin bit boa bog bow box boy bud bug bun bus but buy bye
cab can cap car cat cob cod cog cot cow coy cry cub cue cup cut dab dad dam day den dew did dig dim dip
dog dot dry due dug dye ear eat ebb egg ego elf elk elm emu end era eve ewe eye fan far fat fax fed fee
few fig fin fir fit fix flu fly foe fog for fox fry fun fur gap gas gel gem get gig gum guy gym had ham
has hat hay hen her hey hid him hip his hit hog hop hot how hub hue hug hum hut ice icy ill imp ink inn
ion its ivy jam jar jaw jay jet jig job jog joy jug keg key kid kin kit lab lad lag lap law lay led leg
let lid lie lip lit log lot low mad man map mat may men met mid mix mob mom mop mow mud mug nab nag nap
net new nil nip nod nor not now nun nut oak oar oat odd off oil old one opt orb ore our out owe owl own
pad pal pan par pat paw pay pea peg pen pep per pet pie pig pin pit ply pod pop pot pro pry pub pug pun
pup put rag ram ran rap rat raw ray red rib rid rig rim rip rob rod roe rot row rub rug run rut rye sad
sag sap sat saw say sea see set sew shy sip sir sit six ski sky sly sob sod son sow soy spa spy sub sum
sun tab tag tan tap tar tax tea tee ten the tie tin tip toe ton too top tow toy try tub tug two urn use
van vat vet via vow wag was wax way web wed wet who why wig win wit woe wok won woo wow yak yam yap
yay yes yet yew you zap zip zoo
`;

const W4 = `
able ache acid acre aged also arch area army aunt auto away axis baby back bake bald ball band bank bare
bark barn base bath bead beak beam bean bear beat beef been bell belt bend bent best bike bill bind bird
bite blew blob blot blow blue blur boar boat body boil bold bolt bond bone book boom boot bore born boss
both bowl brag bran brew brim buck bulb bulk bull bump bunk burn bush busy cafe cage cake calf call calm
came camp cane cape card care cart case cash cast cave cell chat chef chew chin chip chop city clam clap
claw clay clip clog club clue coal coat code coil coin cold colt comb come cone cook cool cope copy cord
core cork corn cost cozy crab crew crib crop crow cube cuff curb cure curl cute dale dare dark dart dash
data date dawn deal dear deck deep deer dent desk dial dice diet dime dine dire dirt dish dive dock does
doll dome done door dose dove down doze drag draw drew drip drop drum duck duke dull dune dusk dust duty
each earn ease east easy echo edge edit else emit epic even ever exam exit face fact fade fair fall fame
farm fast fawn fear feed feel feet fell felt fern file fill film find fine fire firm fish fist five flag
flap flat flaw flea fled flew flip flow foal foam fold folk fond font food fool foot fork form fort four
fowl free frog from fuel full fume fund fuse gain gale game gate gave gaze gear gift girl give glad glee
glow glue gnat goal goat gold golf gone good gown grab gram gray grew grid grin grip grow gulf gust hail
hair half hall halt hand hang hare harm harp have hawk haze head heal heap hear heat heel held helm help
herb herd here hero hide high hike hill hint hire hold hole holy home hood hoof hook hoop hope horn hose
host hour huge hull hump hung hunt hush hymn icon idea idle inch into iron isle item jazz jean jest join
joke jump junk just keen keep kept kick kind king kiss kite kiwi knee knew knit knob knot know lace lack
lady laid lake lamb lamp land lane lark last late lawn lazy lead leaf leak lean leap left lend lens lent
less life lift like lily limb lime limp line link lint lion list live load loaf loan lock loft long look
loop lord lore lose loss lost loud love luck lump lung lure lush lute made mail main make male mall mane
many mare mark mask mast mate math maze meal mean meat meet melt memo mend menu mess mice mild mile milk
mill mind mine mint miss mist mite moat mode mole monk mood moon more moss most moth move much mule muse
must myth nail name navy near neat neck need nest news next nice nine node none noon norm nose note noun
oath obey odor ogre okay omen once only onto open oral oval oven over pace pack page paid pail pain pair
pale palm pane pant pare park part pass past path peak pear peel pest pick pier pile pine pink pint pipe
plan play plea plot plow plug plum plus poem poet pole pond pony pool poor pore pork port pose post pour
pout pray prey prop puff pull pump pure push quit quiz race rack raft rage rail rain rake ramp rang rank
rare rash rate read real reap reed reef rein rely rent rest rice rich ride ring ripe rise risk road roam
roar robe rock rode role roll roof room root rope rose rosy rude ruin rule rush rust safe saga sage said
sail sake sale salt same sand sane sang sank save scar seal seam seat seed seek seem seen self sell send
sent shed ship shoe shop shot show shut sick side sift sigh sign silk silt sing sink site size skin skip
slab slam sled slid slim slip slit slot slow slug snag snap snow soak soap soar sock sofa soft soil sold
sole some song soon sore sort soul soup sour span spin spot spun star stay stem step stew stir stop stun
such suit sung sunk sure surf swan swap swim tack tail take tale talk tall tame tank tape task taxi team
tear tell tend tent term tern test text than that them then they thin this tide tidy tied tier tile till
tilt time tint tiny tire toad tofu told toll tone tool tote tour town trap tray tree trim trip true tube tuck
tuna tune turn tusk twig twin type unit upon used user vase vast verb very vest view vine vote wade wage
wait wake walk wall wand want warm warn wash wasp wave wavy weak wear weed week well went were west what
when whip wide wife wild will wind wing wink wipe wire wise wish with woke wolf wood wool word wore work
worm worn wrap yard yarn year yell yoga yolk your zero zone zoom
`;

const W5 = `
about above actor adapt adult after again agent agree ahead alarm album alert alike alive allow alone
along aloud alpha alter amaze amber amuse angel anger angle angry ankle apart apple apply apron arena
argue arise armor aroma arrow aside atlas audio avoid awake award aware awful bacon badge bagel baker
banjo basic basin batch beach beard beast begin being bench berry birth black blade blame bland blank
blast blaze bleak blend bless blind blink bliss block blond bloom blown blunt blush board boast bonus
boost booth bound brain brake brand brass brave bread break breed brick bride brief bring brisk broad
broke brook broom brown brush buddy build built bunch bunny burst cabin cable cadet camel candy canoe
cargo carol carry carve catch cause cedar chain chair chalk champ charm chart chase cheap check cheek
cheer chess chest chick chief child chill chimp chirp choir chord chore chunk cider civic claim clamp
clash clasp class clean clear clerk click cliff climb cling cloak clock close cloth cloud clown coach
coast cobra cocoa coral couch cough count court cover crack craft crane crash crate crawl crazy cream
creek crept crest crisp cross crowd crown crumb crust cubic curly curve cycle daily dairy daisy dance
dealt decor delay delta denim dense depth diary dodge donut dough dozen draft drain drama drank drawn
dream dress dried drift drill drink drive eager eagle early earth easel eight elbow elder elect elite
email ember empty enjoy enter entry equal error essay event every exact exist extra fable faith false
fancy feast fence ferry fetch fever fiber field fifth fifty final flake flame flash flask fleet float
flock flood floor flour fluid flute focus foggy force forge forth forty forum found frame fresh fried
front frost froze fruit fudge funny fuzzy gecko giant given glass gleam glide globe gloom glory glove
goose grace grade grain grand grant grape graph grasp grass gravy great green greet grill groan groom
group grove growl grown guard guess guest guide habit happy hardy harsh haste hatch haven heart heavy
hedge hello hobby honey horse hotel house hover human humid humor hurry ideal igloo image index inlet
inner input irony issue ivory jelly jewel joint jolly judge juice juicy jumbo kayak knack knead kneel
knife knock koala label lance large laser later laugh layer learn lease least leapt leave ledge lemon
level lever light lilac limit linen liner llama local lodge logic loose lotus lower loyal lucky lunar
lunch lyric magic major maker mango manor maple march marsh match maybe mayor medal media melon mercy
merit merry metal meter midst might mimic minor minus mixer model moist money month moose moral motor
motto mount mouse mouth movie muddy mural music naive nanny nerve never niece night noble noise north
notch novel nurse nylon oasis ocean offer often olive onion onset opera orbit order organ other otter
ought ounce outer owner paint panda panel panic paper parka parse party pasta paste patch pause peace
peach pearl pedal penny perch petal phase phone photo piano piece pilot pinch pitch pizza place plaid
plain plane plank plant plate plaza plead pleat pluck plumb plume plump plush point polar porch pouch
pound power press price pride prime print prior prism prize probe proof proud prove prowl prune pulse
punch pupil puppy purse quack quail quake queen query quest quick quiet quilt quite quota quote radar
radio rally ranch range rapid ratio raven reach react ready realm rebel refer relax relay remit reply
rider ridge right rigid rinse ripen risen risky rival river roast robin robot rocky rodeo roomy roost
rough round route royal ruler rumor rural rusty saint salad salon salsa sandy satin sauce sauna scale
scarf scene scent scoop scope score scout scrap screw scrub seize sense serve setup seven shade shady
shake shall shape share shark sharp shave shawl sheep sheet shelf shell shift shine shiny shirt shock
shore short shout shown shrub sight silly since siren sixty skate skill skirt slate sleek sleep sleet
slice slide slime slope smart smell smile smoke snack snail snake sneak sniff snore snowy sober solar
solid solve sonic sorry sound south space spade spare spark speak spear speed spell spend spice spicy
spike spill spine spoke spoon sport spout spray spree squad squid stack staff stage stain stair stake
stale stall stamp stand stare start state steak steal steam steel steep steer stern stick still sting
stock stone stood stool stoop store stork storm story stove straw stray strip stuck study stuff stump
style sugar suite sunny super surge swamp swarm sweat sweep sweet swept swift swing swirl sword syrup
table taken tango tasty teach teeth tempo tenor tense tenth thank theme there thick thief thing think
third thorn those three threw thumb tiger tight timer tired title toast today token tonic topic torch
total touch tough towel tower trace track trade trail train trait tread treat trend trial tribe trick
tried troop trout truck truly trunk trust truth tulip tutor twice twirl twist ultra uncle under unite
unity until upper upset urban usage usual vapor vault venue verse video vigor vinyl viola visit vital
vivid vocal voice wagon waist watch water weary weave wedge weird whale wheat wheel where which while
whirl whisk white whole whose widen width woman world worry worth would woven wrist write wrong wrote
yacht yearn yeast yield young youth zebra
`;

const W6 = `
admire advice almost always anchor animal answer arrive artist attend autumn banana basket become before
behind better beyond border borrow bottle bottom branch breeze bridge bright broken bubble bucket butter
button camera candle canvas carpet carrot castle center change charge cheese choose circle clever closet
coffee cookie corner cotton cousin create credit custom dancer danger debate decide degree delete depend
design detail dinner direct divide doctor donkey double dragon driver during easily editor effect effort
eleven empire engine enlist enough entire escape estate expect expert fabric family famous farmer father
figure filter finger finish flight flower follow forest forget formal freeze friend frozen gander garage
garden gather gentle giggle ginger glance global golden gravel ground growth guitar hammer handle happen
health heater height helmet hidden honest humble hungry hunter income indoor infant inside insect intend
invent invite island jacket jigsaw jungle junior kettle kitten ladder lately launch leader legend lesson
letter liquid listen little lively lizard locker lonely lovely magnet manage manner marble marine market
master matter meadow medium member memory mental method middle minute mirror mobile modern moment monkey
mother muffin native nature nearby nearly needle nephew normal notice number object office online option
orange origin outfit oyster paddle palace parade pardon parent parrot pastel pastry peanut pebble pencil
people pepper period person pickle picnic pigeon pillow planet player plenty pledge pocket polite portal
poster potato praise prefer pretty prince public purple pursue puzzle ranger rather reader reason recent
recipe record reduce reform relief remain remote repair repeat report rescue result retire return reward
rhythm ribbon riddle rocket rubber safari safety saddle sailor salmon salute sample sandal saucer scarce
scheme school screen script search season second secret secure select senior series settle shadow shower
shrimp signal silent silver simple single sister sketch skater slight smooth soccer social source speech
sphere spider splash sponge spirit spring square squash stable statue steady sticky stitch strand stream
street stripe strong studio sturdy submit subtle sudden summer sunset supply survey switch symbol system
tablet tackle talent target teapot temple tender tennis thirty thread thrill throne ticket tinsel tomato
travel treaty trophy tunnel turtle twelve twenty unique update useful vacuum valley vanish velvet vendor
verify violet violin visual volume voyage waiter wallet walrus warmth wealth weekly weight window winter wisdom
within wizard wonder wooden worthy writer yellow yogurt zipper
`;

const W7 = `
ability account achieve address advance airport amazing ancient another anybody apology apricot arrival
article artwork attempt auction average awkward balance balloon bandage banquet bargain battery bedroom
beehive believe benefit between bicycle billion biscuit blanket blossom bouquet bowling bracket breathe
brother brownie buffalo builder cabbage cabinet caramel careful cartoon catalog ceiling central century
certain chamber channel chapter charity cheetah chicken chimney circuit citizen classic climate clothes
coconut collect college comfort command comment company compare compass complex concert confirm connect
contain content contest control correct cottage counter country courage cricket crimson crystal culture
cupcake curious current curtain cushion custard decimal declare decline default delight deliver dentist
deposit desktop dessert diamond digital display distant dolphin drawing drummer eastern economy edition
elegant element emerald evening example excited exhibit explain explore express extreme factory fashion
feather fiction fifteen finance fishing fitness florist fortune forward founder freedom freight gallery
general genuine giraffe glacier glimpse gondola gorilla grammar granite gravity grocery habitat haircut
hamster harmony harvest healthy hearing heating helpful herself highway himself history holiday horizon
housing however hundred iceberg imagine improve include inspire install instant instead journal journey
justice kitchen kingdom ladybug lantern laundry leather lecture leisure lettuce library license limited
lobster logical machine magical mailbox mammoth manager mansion meaning measure medical meeting mention
message million mineral minimum miracle mission mistake mixture monitor monster morning musical mustard
mystery natural neither network nothing nowhere numeral oatmeal obvious octopus officer opinion orchard
organic ostrich outdoor outside overall package painter pancake panther parking partner passage passion
patient pattern payment peacock penguin percent perfect perhaps physics pianist picture pilgrim pioneer
plastic platter popcorn popular portion postage predict premium prepare present prevent primary printer
private problem process produce product profile program project promise protect protein proverb provide
publish pudding pumpkin purpose pyramid quality quarter rainbow reality receipt recover reflect regular
release replace request respect respond restore reverse rooster routine sandbox satisfy sausage scholar
science scooter seaside section serious service session setting shelter sheriff shortly silence similar
sincere sparrow speaker special sponsor squeeze stadium station stomach storage strange stretch student
subject success suggest summary sunrise support supreme surface survive sweater teacher tension texture
theater thinker thought thunder tonight tornado tourist towards traffic trainer transit tribute trivial
trouble trumpet typical unicorn uniform unknown unusual upgrade variety various vehicle version veteran
victory village vintage virtual visible visitor vitamin volcano wealthy weather website wedding
weekend welcome western whisper whistle without witness writing written
`;

let cachedList: string[] | null = null;
let cachedSet: Set<string> | null = null;

/** Every dictionary word, uppercase, 3–7 letters. */
export function dictionaryWords(): string[] {
  if (!cachedList) {
    const all = [W3, W4, W5, W6, W7]
      .join(' ')
      .trim()
      .split(/\s+/)
      .map((w) => w.toUpperCase())
      .filter((w) => /^[A-Z]{3,7}$/.test(w));
    cachedList = Array.from(new Set(all));
  }
  return cachedList;
}

export function isDictionaryWord(word: string): boolean {
  if (!cachedSet) cachedSet = new Set(dictionaryWords());
  return cachedSet.has(word.toUpperCase());
}
