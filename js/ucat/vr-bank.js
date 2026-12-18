/* UCAT Verbal Reasoning passages.
 *
 * Every passage and question here is ORIGINAL, written for this site. Places,
 * organisations and events marked (fictional) below are invented. Nothing is
 * copied or paraphrased from official UCAT material or commercial banks.
 *
 * Format (matches the real VR subtest): a passage followed by 4 questions,
 * either True / False / Can't tell statements or 4-option questions.
 *
 *   tf(statement, "T" | "F" | "C", explanation)
 *   mc(prompt, [CORRECT, wrong, wrong, wrong], explanation)   // shuffled at runtime
 *
 * True = the passage states it or it must follow from the passage.
 * False = the passage contradicts it.
 * Can't tell = the passage does not give enough information either way.
 */
(function (root) {
  "use strict";

  const tf = (statement, a, explanation) => ({ type: "tf", statement, a, explanation });
  const mc = (prompt, options, explanation) => ({ type: "mc", prompt, options, explanation });

  const PASSAGES = [
    {
      id: "containers", title: "The shipping container",
      text: [
        "Before the mid-twentieth century, loading a cargo ship was slow and labour-intensive. Goods arrived at the dock in sacks, barrels and crates of every shape, and teams of dockworkers packed them into the hold by hand, a process that could keep a vessel in port for a week or more. Theft and breakage were common, and the cost of handling the cargo often exceeded the cost of the voyage itself.",
        "The steel shipping container changed this by turning cargo into a uniform unit. Because every box shared the same external dimensions and corner fittings, cranes could lift it straight from a lorry or train onto a ship without the contents ever being touched. Ports that invested in specialised cranes and large storage yards saw turnaround times fall from days to hours.",
        "The change was not welcomed everywhere. Many traditional ports, hemmed in by city streets, lacked the space for container yards and lost business to newer terminals built on open land. Dock employment fell sharply, and in several cities the decline of the waterfront reshaped entire neighbourhoods.",
        "Economists still debate how much containerisation contributed to the growth of world trade. Some argue it was the single most important factor in the late-twentieth-century trade boom; others point out that tariffs fell and new trade agreements were signed over the same period, making the separate effect of each difficult to isolate.",
      ],
      questions: [
        tf("Before containers, the cost of handling cargo was sometimes greater than the cost of the voyage.", "T", "The first paragraph says handling costs 'often exceeded the cost of the voyage itself'."),
        tf("Containerisation increased the number of people employed at docks.", "F", "The third paragraph says dock employment 'fell sharply'."),
        tf("Container ships travel faster at sea than the cargo ships that came before them.", "C", "The passage discusses time spent in port, not speed at sea."),
        mc("Which statement best reflects the passage's view of containerisation's effect on world trade?", [
          "Its exact contribution is uncertain because other changes happened at the same time.",
          "It was certainly the main cause of the late-twentieth-century trade boom.",
          "It had little or no effect on world trade.",
          "It mattered less than falling tariffs.",
        ], "The final paragraph presents both views and says the separate effect of each factor is 'difficult to isolate'."),
      ],
    },
    {
      id: "sleep-memory", title: "Sleep and memory",
      text: [
        "Researchers have long suspected that sleep plays a role in memory, but only in recent decades have experiments begun to clarify how. In a typical study, volunteers learn a list of word pairs in the evening and are tested the following morning; a second group learns the same list in the morning and is tested that evening after a normal day awake. Although the gap between learning and testing is the same, the group that slept usually recalls more.",
        "One explanation is that during deep sleep the brain replays recently acquired information, strengthening the connections that represent it. Recordings in animals have shown patterns of neural activity during sleep that closely resemble those observed while the animal was learning a route through a maze earlier in the day.",
        "However, sleep does not appear to benefit all kinds of memory equally. Some studies find the strongest effects for facts and word lists, while others report larger gains for motor skills such as typing a sequence of keys. Differences in study design, including how long participants sleep and how memory is measured, may explain some of the disagreement.",
        "Critics also note that people tested in the evening may simply be more tired or distracted than those tested in the morning, a confound that more recent studies try to control by testing both groups at the same time of day after different intervals.",
      ],
      questions: [
        tf("In the typical study described, both groups have the same interval between learning and testing.", "T", "The first paragraph says 'the gap between learning and testing is the same'."),
        tf("All studies agree that sleep benefits motor skills more than word lists.", "F", "The third paragraph says studies disagree: some find the strongest effects for word lists."),
        tf("Animal studies have proved that replay during sleep causes better performance in mazes.", "C", "The passage says activity during sleep resembles activity during learning; it does not say this has been shown to cause better performance."),
        mc("What is the 'confound' referred to in the final paragraph?", [
          "Evening-tested participants may do worse because they are tired, not because they have not slept.",
          "Animals and humans store memories in different ways.",
          "Some participants sleep for longer than others.",
          "Word lists are easier to remember than motor skills.",
        ], "The final paragraph describes tiredness or distraction at evening testing as an alternative explanation, controlled for by testing at the same time of day."),
      ],
    },
    {
      id: "urban-heat", title: "Cooling the city",
      text: [
        "City streets are often several degrees warmer than the surrounding countryside, a pattern known as the urban heat island effect. Dark roofs and roads absorb sunlight during the day and release the stored heat at night, while the scarcity of vegetation means less cooling through evaporation. The effect is usually strongest after sunset, when rural areas cool quickly but built-up areas do not.",
        "Planting street trees is one of the most frequently proposed remedies. A mature tree shades the pavement beneath it and releases water vapour through its leaves, and measurements beneath large canopies have recorded surface temperatures far lower than on nearby unshaded asphalt. Trees also offer benefits unrelated to temperature, such as absorbing rainfall and providing habitat for birds.",
        "Yet trees are not a simple solution. Young saplings provide little shade for many years, and in dry climates they may need regular watering, which costs money and uses scarce supplies. Roots can lift paving and damage underground pipes if species are poorly chosen. Some councils have therefore turned to reflective 'cool roofs' and lighter road surfaces, which take effect immediately, although critics warn that reflected light can increase glare for pedestrians.",
        "Most specialists now recommend combining several approaches rather than relying on any single measure.",
      ],
      questions: [
        tf("The urban heat island effect is usually more pronounced after sunset than during the day.", "T", "The first paragraph says the effect 'is usually strongest after sunset'."),
        tf("Cool roofs take many years to start reducing temperatures.", "F", "The third paragraph says cool roofs and lighter roads 'take effect immediately'."),
        tf("Street trees reduce air pollution in cities.", "C", "Air pollution is not mentioned. The non-temperature benefits listed are absorbing rainfall and providing habitat."),
        mc("Which of the following is NOT given in the passage as a drawback of street trees?", [
          "They increase glare for pedestrians.",
          "Young trees provide little shade for many years.",
          "They may need regular watering in dry climates.",
          "Their roots can damage underground pipes.",
        ], "Glare is a criticism of reflective cool roofs, not of trees."),
      ],
    },
    {
      id: "marrowfield-library", title: "Marrowfield's library (fictional)",
      text: [
        "When the town of Marrowfield opened its first public library in 1891, borrowing was far from free. Members paid an annual subscription, and the committee that ran the library reserved the right to refuse anyone it considered of poor character. The collection, donated largely by a retired mill owner, consisted mainly of sermons, travel writing and agricultural manuals.",
        "Within twenty years, the institution had changed considerably. A bequest from a local doctor allowed the committee to abolish the subscription in 1908, and borrowing figures rose more than threefold over the following decade. The committee minutes record repeated complaints that novels, which the founders had deliberately excluded, were now the most requested items; by 1915 a separate fiction shelf had been installed.",
        "The reading room also became a meeting place. Records show that it hosted evening classes in arithmetic and bookkeeping for mill workers, and during the war it served as a collection point for letters to soldiers abroad.",
        "Historians who have studied the minutes caution against treating Marrowfield as typical. The doctor's bequest was unusually generous, and neighbouring towns of a similar size did not abolish their fees until much later.",
      ],
      questions: [
        tf("The library was free to use when it first opened.", "F", "The first paragraph says members paid an annual subscription."),
        tf("Abolishing the subscription was the reason borrowing rose more than threefold.", "C", "The passage reports that borrowing rose after 1908 but does not say the change in fees caused the rise."),
        tf("Novels were not part of the library's original collection.", "T", "The second paragraph says the founders had 'deliberately excluded' novels."),
        mc("Why do historians caution against treating Marrowfield as typical?", [
          "Its bequest was unusually generous and it abolished fees earlier than similar towns.",
          "Its committee minutes are incomplete.",
          "It was the first public library in the region.",
          "Its collection was donated by a single mill owner.",
        ], "The final paragraph gives exactly these two reasons."),
      ],
    },
    {
      id: "soil-plastics", title: "Plastics in the soil",
      text: [
        "Most research on plastic pollution has focused on the oceans, but a growing number of scientists argue that soils may contain even larger quantities of small plastic fragments. Sources include the breakdown of plastic sheeting used to cover crops, fibres from synthetic clothing that end up in sewage sludge spread on fields, and litter carried by wind and rain.",
        "Measuring the problem is difficult. Unlike seawater, soil is a complex mixture of minerals, organic matter and living organisms, and separating tiny plastic particles from it requires lengthy laboratory procedures. Different research groups use different methods, so published estimates vary widely and are hard to compare.",
        "The consequences are also uncertain. Laboratory experiments have shown that high concentrations of microplastics can alter soil structure and affect the growth of earthworms, but the concentrations used are often far higher than those measured in real fields. Whether plastics in soil can be taken up by food crops in significant amounts remains an open question.",
        "Some countries have begun to restrict the spreading of sewage sludge on farmland, partly because of concerns about plastics, though other contaminants such as heavy metals have also played a role in these decisions.",
      ],
      questions: [
        tf("Sewage sludge is one route by which plastic fibres reach farmland.", "T", "The first paragraph lists fibres in sewage sludge spread on fields as a source."),
        tf("Estimates of soil microplastics from different research groups are easy to compare.", "F", "The second paragraph says they 'vary widely and are hard to compare'."),
        tf("Food crops absorb harmful amounts of microplastics from the soil.", "C", "The third paragraph says whether crops take up significant amounts 'remains an open question'."),
        mc("According to the passage, why might laboratory findings overstate the effects of microplastics on soil?", [
          "Experiments often use far higher concentrations than are found in real fields.",
          "Laboratory soils do not contain earthworms.",
          "Laboratory methods cannot detect small particles.",
          "Experiments are run over too short a period.",
        ], "The third paragraph says the concentrations used 'are often far higher than those measured in real fields'."),
      ],
    },
    {
      id: "four-day-week", title: "A four-day week (fictional firm)",
      text: [
        "In 2023 the software firm Corvane allowed its 140 staff to work a four-day week for six months with no reduction in pay. Employees were expected to complete the same amount of work as before, and managers tracked output using the number of customer support tickets resolved and software updates delivered.",
        "At the end of the trial, the company reported that output had remained stable while sick days had fallen by around a third. In a staff survey, nine out of ten employees said they wanted the arrangement to continue, and the firm made it permanent.",
        "Not every team adapted equally well. The customer support team, which had to provide cover five days a week, introduced a rota so that staff took different days off; several members reported that this made it harder to coordinate with colleagues. The sales team, by contrast, found that its clients rarely noticed the change.",
        "Commentators have pointed out that a firm choosing to run such a trial may already have a culture well suited to it, and that results from a single company of this size cannot be assumed to apply to larger organisations, or to industries such as manufacturing where output depends more directly on hours worked.",
      ],
      questions: [
        tf("Corvane's employees received lower pay during the trial.", "F", "The first paragraph says there was 'no reduction in pay'."),
        tf("The customer support team continued to provide cover five days a week.", "T", "The third paragraph says the team had to provide five-day cover and used a rota to do so."),
        tf("Corvane's profits rose during the trial.", "C", "The passage reports output, sick days and staff views, but nothing about profits."),
        mc("Which of the following, if true, would most weaken the claim that Corvane's results would apply to other companies?", [
          "Corvane's staff were already unusually motivated and flexible before the trial.",
          "Sick days at Corvane fell by around a third.",
          "Corvane's sales clients rarely noticed the change.",
          "Corvane made the four-day week permanent.",
        ], "The final paragraph notes that a firm running such a trial may already have a suitable culture; evidence of this makes generalising less safe. The other options are results of the trial itself."),
      ],
    },
    {
      id: "pollinators", title: "Wild pollinators",
      text: [
        "Honeybees are often described as the most important pollinators of crops, and in many regions commercial hives are moved from farm to farm to pollinate orchards as they come into flower. Yet studies across a range of crops have found that wild insects, including solitary bees, hoverflies and some beetles, frequently contribute as much to pollination as managed honeybees, and in some cases more.",
        "One reason is behaviour. Honeybees tend to work along a single row of plants, whereas some wild species move between rows, which can increase cross-pollination in crops that need pollen from a different variety. Wild bees may also remain active in cooler or wetter weather when honeybees stay in the hive.",
        "Relying on a single managed species carries risks. Honeybee colonies can be weakened by parasites and disease, and large numbers of hives transported together may spread infections between apiaries. Farmers who keep hedgerows and patches of wildflowers can support wild pollinators, but these areas take land out of production and may harbour pests.",
        "The balance between these costs and benefits differs from farm to farm, and researchers are cautious about recommending a single strategy for all.",
      ],
      questions: [
        tf("Some wild pollinators remain active in weather in which honeybees do not.", "T", "The second paragraph says wild bees may stay active in cooler or wetter weather 'when honeybees stay in the hive'."),
        tf("Studies show that wild insects pollinate every crop more effectively than honeybees.", "F", "The first paragraph says wild insects 'frequently' contribute as much, 'and in some cases more', not in every case."),
        tf("Keeping hedgerows increases crop yields on most farms.", "C", "The passage lists costs and benefits of hedgerows but gives no information about overall yields."),
        mc("The passage suggests some wild species benefit crops that need pollen from a different variety because they:", [
          "move between rows of plants.",
          "visit more flowers per hour.",
          "carry larger amounts of pollen.",
          "are resistant to parasites.",
        ], "The second paragraph links moving between rows to increased cross-pollination."),
      ],
    },
    {
      id: "kessel-hoard", title: "The Kessel hoard (fictional)",
      text: [
        "In 2019 a metal-detecting club working on farmland near the village of Kessel uncovered a pot containing 214 silver coins. Archaeologists called to the site found that the pot had been buried in a shallow pit, and that the most recent coin in it had been struck around the year 870.",
        "A hoard of this kind is often interpreted as savings hidden during a period of danger by an owner who never returned to collect them. The region is known to have suffered repeated raids in the late ninth century, and two other hoards of similar date have been found within twenty kilometres.",
        "Not all specialists accept this reading. Some point out that burying valuables was a normal way of storing wealth at the time, even in peaceful conditions, and that the hoards we find are simply the small fraction that were never recovered. Others suggest that some hoards were offerings, deliberately left in the ground for good, although the shallow pit at Kessel makes that less likely in this case.",
        "The coins themselves come from at least five different mints, two of them several hundred kilometres away, suggesting that their owner had contact with long-distance trade.",
      ],
      questions: [
        tf("The hoard contained more than 200 coins.", "T", "The first paragraph says the pot contained 214 silver coins."),
        tf("The owner of the Kessel hoard was killed in a raid.", "C", "Raids are one possible explanation for why hoards were not recovered, but nothing is known about this owner's fate."),
        tf("Every coin in the hoard was made at a nearby mint.", "F", "The final paragraph says two of the mints were several hundred kilometres away."),
        mc("Why do some specialists think the Kessel hoard was unlikely to have been an offering?", [
          "It was buried in a shallow pit.",
          "It contained coins from distant mints.",
          "Other hoards have been found nearby.",
          "Offerings were never made in this period.",
        ], "The third paragraph says 'the shallow pit at Kessel makes that less likely'."),
      ],
    },
    {
      id: "open-placebo", title: "Honest placebos",
      text: [
        "A placebo is a treatment with no active ingredient, such as a sugar pill, that can nevertheless lead patients to report feeling better. Traditionally, researchers assumed that placebos only work if patients believe they are receiving real medicine. This assumption raised ethical objections to using placebos outside clinical trials, since it seemed to require deceiving the patient.",
        "Several small studies have challenged that assumption. In so-called open-label trials, patients with conditions such as chronic back pain or irritable bowel syndrome were told plainly that they were taking inactive pills, yet many still reported greater improvement than patients who received no pills at all.",
        "The findings have attracted both interest and scepticism. Supporters suggest that the ritual of taking a pill, and the expectation of care that comes with it, may trigger genuine changes in how symptoms are experienced. Critics respond that the outcomes measured were largely self-reported, that patients who volunteer for such trials may be unusually hopeful, and that participants inevitably know which group they are in.",
        "Larger trials are now under way. Even if the effect is confirmed, researchers stress that open-label placebos would be intended to complement rather than replace established treatments.",
      ],
      questions: [
        tf("Patients in open-label trials were told that their pills were inactive.", "T", "The second paragraph says they 'were told plainly that they were taking inactive pills'."),
        tf("Researchers propose using open-label placebos instead of established treatments.", "F", "The final paragraph says they would 'complement rather than replace' established treatments."),
        tf("Open-label placebos work better than placebos given without the patient's knowledge.", "C", "The trials compared open-label placebos with no pills, not with concealed placebos."),
        mc("Which of the following is a criticism of open-label placebo trials mentioned in the passage?", [
          "Their outcomes relied largely on what patients reported themselves.",
          "They involved too many participants.",
          "Patients were deceived about their treatment.",
          "They only studied back pain.",
        ], "The third paragraph says critics note the outcomes 'were largely self-reported'."),
      ],
    },
    {
      id: "penwyn-flooding", title: "Penwyn's flood defences (fictional)",
      text: [
        "The coastal town of Penwyn has flooded three times in the past fifteen years, most seriously in 2016, when water reached the ground floor of more than two hundred homes. After that flood, the regional council asked engineers to compare two options: a concrete sea wall along the harbour front, or 'managed retreat', in which some low-lying land would be allowed to flood and a number of properties would be bought by the council and demolished.",
        "The engineers estimated that, once maintenance was included, the sea wall would cost roughly twice as much as managed retreat over thirty years, but it would protect every existing property. Managed retreat would also create salt marsh, which absorbs wave energy and provides habitat for wading birds.",
        "Residents were divided. Business owners on the harbour front, whose premises the wall would protect, mostly supported it, while many of the households whose homes would be purchased objected to being asked to leave. Some argued that the compensation offered would not cover the cost of a comparable house elsewhere in the area.",
        "The council has postponed a final decision until a public consultation, due to close next spring, has been completed.",
      ],
      questions: [
        tf("Over thirty years, managed retreat is expected to be the cheaper option.", "T", "The second paragraph says the wall would cost roughly twice as much as managed retreat over thirty years."),
        tf("The council has decided to build the sea wall.", "F", "The final paragraph says the council has postponed its decision."),
        tf("Most residents of Penwyn support managed retreat.", "C", "The passage says residents were divided and describes some groups' views, but not what the majority think."),
        mc("Which benefit of managed retreat is mentioned in the passage?", [
          "It creates habitat that also absorbs wave energy.",
          "It protects every existing property.",
          "It is supported by harbour-front businesses.",
          "It requires no compensation payments.",
        ], "The second paragraph says the salt marsh absorbs wave energy and provides habitat for wading birds."),
      ],
    },
    {
      id: "language-age", title: "Age and language learning",
      text: [
        "It is widely believed that children learn languages more easily than adults. Studies of immigrants support part of this belief: people who arrive in a new country as young children usually end up speaking its language with a native-like accent, whereas those who arrive as adults rarely do, even after decades of residence.",
        "The picture is different when the speed of early progress is measured. In classroom settings, adolescents and adults often make faster initial gains than young children, particularly in grammar and vocabulary, probably because they can use deliberate study strategies and already understand how a first language works.",
        "Researchers disagree about why early learners have a long-term advantage. One view holds that the brain becomes less flexible after a 'critical period' in childhood. Another emphasises circumstances: children typically attend school in the new language and make friends through it, while adults may work alongside speakers of their first language and have fewer opportunities to practise.",
        "The two explanations are not mutually exclusive, and it is difficult to design studies that separate them, since age at arrival tends to be linked to the kind of exposure a person receives.",
      ],
      questions: [
        tf("Adults who move to a new country rarely develop a native-like accent in its language.", "T", "The first paragraph says those who arrive as adults 'rarely do', even after decades."),
        tf("In classroom settings, young children make faster initial progress than adults.", "F", "The second paragraph says adolescents and adults often make faster initial gains."),
        tf("The critical period for language learning ends at about the age of twelve.", "C", "The passage mentions a critical period in childhood but gives no age."),
        mc("Why is it difficult to decide between the two explanations?", [
          "Age at arrival tends to be linked to the amount and type of exposure a person gets.",
          "Few immigrants are willing to take part in research.",
          "Accents cannot be measured reliably.",
          "Both explanations have already been disproved.",
        ], "The final paragraph gives this as the reason the explanations are hard to separate."),
      ],
    },
    {
      id: "aldmoor-museum", title: "Free entry at Aldmoor (fictional)",
      text: [
        "In 2021 the Aldmoor Museum of Science, which had charged adults £12 for entry, removed its admission fee and asked visitors for a voluntary donation instead. The decision followed a fall in visitor numbers and a report showing that most of its visitors came from the wealthiest third of local postcodes.",
        "In the first year after the change, visitor numbers almost doubled. Donations raised around 40 per cent of what tickets had previously brought in, but spending in the café and shop rose sharply, so the overall shortfall was smaller than expected. The museum also received an increased grant from the city council, which cited the change as evidence of the museum's commitment to the community.",
        "A survey of visitors found that the share coming from less wealthy postcodes had risen, but only modestly. Staff noted that many of the additional visits were made by families who had previously come once and now returned several times a year.",
        "The museum's director has said that free entry will continue for at least three more years, but that this depends on the council grant being maintained.",
      ],
      questions: [
        tf("In the first year, donations raised less money than tickets had previously done.", "T", "Donations raised around 40 per cent of previous ticket income."),
        tf("After the change, most visitors came from less wealthy postcodes.", "F", "The survey found only a modest rise in that share, after a report that most visitors came from the wealthiest third."),
        tf("The museum made a profit in the first year without an admission fee.", "C", "The passage mentions a shortfall that was smaller than expected, and an increased grant, but gives no overall figure."),
        mc("According to the passage, the continuation of free entry depends on:", [
          "the council grant being maintained.",
          "visitor numbers continuing to rise.",
          "income from the café and shop.",
          "the results of the visitor survey.",
        ], "The final paragraph states this directly."),
      ],
    },
    {
      id: "farm-antibiotics", title: "Antibiotics on the farm",
      text: [
        "Antibiotics are used in livestock farming not only to treat sick animals but, in some countries, to prevent disease in crowded conditions and, historically, to make animals grow faster. Because bacteria exposed to antibiotics can evolve resistance, scientists have long worried that farm use contributes to resistant infections in people.",
        "Tracing the link is complicated. Resistant bacteria can pass from animals to humans through meat, through direct contact with farm workers, or via manure that contaminates water and crops. At the same time, much of the resistance found in human infections arises from the use of antibiotics in human medicine itself, and genetic studies suggest that the relative importance of each route varies between bacterial species.",
        "Several countries have banned the use of antibiotics to promote growth. Where such bans have been introduced, the total quantity of antibiotics sold for animals has generally fallen, although in some cases the use of antibiotics to treat disease increased in the years immediately afterwards, as farmers adjusted their methods.",
        "Most experts agree that reducing unnecessary use in both medicine and agriculture is desirable, but they disagree about how much reductions on farms alone would lower resistance in human patients.",
      ],
      questions: [
        tf("Manure is one possible route by which resistant bacteria reach people.", "T", "The second paragraph lists manure contaminating water and crops as a route."),
        tf("Farm use is the main cause of antibiotic resistance in human infections.", "C", "The passage says much resistance comes from human medicine and the importance of each route varies; it does not identify a main cause."),
        tf("Wherever growth-promotion bans were introduced, antibiotic use for treating disease fell.", "F", "The third paragraph says in some cases treatment use increased afterwards."),
        mc("According to the passage, most experts agree that:", [
          "unnecessary antibiotic use should be reduced in both medicine and farming.",
          "banning farm use alone would greatly reduce resistance in humans.",
          "antibiotics should never be given to animals.",
          "resistance spreads to humans mainly through meat.",
        ], "The final paragraph states the area of agreement, and that experts disagree about the effect of farm reductions alone."),
      ],
    },
    {
      id: "hollin-railway", title: "Reopening the Hollin line (fictional)",
      text: [
        "The branch railway between Hollin and Sare closed in 1964, when passenger numbers had fallen to a few dozen a day and the line was losing money. For the next half-century, the two towns were linked only by a bus service that took around fifty minutes, compared with twenty-two minutes by train.",
        "A campaign to reopen the line began in the 1990s, led by residents who argued that Sare's population had grown and that road congestion had worsened. Opponents questioned whether enough people would use a reopened line to justify the cost, pointing out that most residents now owned cars. The old route had also been partly built over, and a new section would be needed to bypass a housing estate.",
        "The line finally reopened in 2022 after funding was secured from the national government. In its first year it carried about 60 per cent more passengers than the forecast on which the funding had been based. The bus company subsequently reduced its Hollin–Sare service from every twenty minutes to every hour.",
        "Campaigners for reopening other closed lines have cited the Hollin–Sare example, but transport planners warn that every route has different circumstances.",
      ],
      questions: [
        tf("The reopened railway follows exactly the same route as the original line.", "F", "The second paragraph says a new section was needed to bypass a housing estate."),
        tf("In its first year, the reopened line carried more passengers than had been forecast.", "T", "It carried about 60 per cent more than the forecast."),
        tf("A train journey between Hollin and Sare now takes twenty-two minutes.", "C", "Twenty-two minutes was the journey time before 1964; the passage does not give the time on the reopened line."),
        mc("What happened to the bus service after the railway reopened?", [
          "It became less frequent.",
          "It was withdrawn completely.",
          "It was extended beyond Sare.",
          "Its journey time was reduced.",
        ], "It was reduced from every twenty minutes to every hour."),
      ],
    },
    {
      id: "octopus", title: "Octopus minds",
      text: [
        "Octopuses have attracted scientific interest because they display behaviours often associated with intelligence, despite having evolved along a very different path from mammals and birds. In laboratory studies they have learned to open screw-top jars to reach food, and some individuals have been observed escaping from their tanks at night.",
        "Unlike vertebrates, which concentrate most of their nerve cells in the brain, an octopus has a large proportion of its nerve cells in its arms. Each arm can respond to touch and taste with some independence, which has led some researchers to describe the animal's nervous system as partly decentralised.",
        "Studying octopus cognition presents practical problems. Most species live for only one or two years, leaving little time for long-term experiments, and individuals vary greatly in temperament: some are bold and investigate new objects immediately, while others hide. Results obtained from a small number of animals may therefore not represent the species as a whole.",
        "These findings have influenced regulation. Some jurisdictions now include octopuses in animal welfare laws that previously covered only vertebrates, requiring researchers to justify their experiments and minimise suffering.",
      ],
      questions: [
        tf("An octopus has more nerve cells in its arms than in its brain.", "C", "The passage says 'a large proportion' are in the arms, which does not tell us whether it is more than half."),
        tf("Individual octopuses all respond to new objects in a similar way.", "F", "The third paragraph says individuals 'vary greatly in temperament'."),
        tf("Some animal welfare laws that now cover octopuses originally applied only to vertebrates.", "T", "The final paragraph states this."),
        mc("Which of these is given as a practical difficulty in studying octopus cognition?", [
          "Their short lifespans limit long-term experiments.",
          "They cannot be kept in laboratories.",
          "Their arms cannot detect taste.",
          "They are inactive at night.",
        ], "The third paragraph says most species live only one or two years. The passage also contradicts the other options."),
      ],
    },
    {
      id: "remote-gp", title: "Remote GP appointments (fictional district)",
      text: [
        "During the pandemic, many general practices moved most consultations from face-to-face appointments to telephone and video calls. Several practices in the Westbrook district have kept a large share of remote appointments since then, arguing that they allow doctors to see more patients and save travel time for people who live far from the surgery.",
        "A local patient survey found that satisfaction with remote consultations was high among working-age adults, who valued not having to take time off work. Satisfaction was lower among patients aged over seventy-five, some of whom reported difficulty hearing on the telephone or using video software.",
        "Doctors in the district have raised a different concern: some conditions are hard to assess without a physical examination, so a remote consultation may end with the patient being asked to come in anyway, using two appointments where one would have been enough. No figures have yet been published on how often this happens.",
        "The district's health board has asked practices to ensure that any patient who requests a face-to-face appointment can be offered one, but it has not set a limit on the proportion of consultations carried out remotely.",
      ],
      questions: [
        tf("Patients over seventy-five were more satisfied with remote consultations than working-age adults.", "F", "The second paragraph says satisfaction was lower among the over-seventy-fives."),
        tf("Remote consultations frequently lead to a second, face-to-face appointment.", "C", "Doctors say it can happen, but 'no figures have yet been published on how often'."),
        tf("Some patients have had difficulty using video software.", "T", "The second paragraph says some older patients reported difficulty using video software."),
        mc("What has the health board asked practices to do?", [
          "Offer a face-to-face appointment to any patient who requests one.",
          "Limit remote consultations to half of all appointments.",
          "Stop offering video consultations.",
          "Publish figures on repeat appointments.",
        ], "The final paragraph states this, and says no limit on remote consultations has been set."),
      ],
    },
  ];

  // ---------------------------------------------------------------- build sets
  const TF_OPTIONS = ["True", "False", "Can't tell"];
  const TF_INDEX = { T: 0, F: 1, C: 2 };
  let rand = Math.random;
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function toQuestion(q) {
    if (q.type === "tf") {
      return { prompt: q.statement, options: TF_OPTIONS.slice(), answer: TF_INDEX[q.a], explanation: q.explanation, kind: "tf" };
    }
    const opts = shuffle(q.options);
    return { prompt: q.prompt, options: opts, answer: opts.indexOf(q.options[0]), explanation: q.explanation, kind: "mc" };
  }

  let seq = 0;
  function buildSet(p) {
    return {
      id: "vr-" + Date.now().toString(36) + "-" + (seq++), templateId: p.id, title: p.title,
      stimulusHtml: p.text.map((para) => "<p>" + esc(para) + "</p>").join(""),
      questions: p.questions.map(toQuestion),
    };
  }

  // Prefer passages the user hasn't seen recently (kept in localStorage).
  const SEEN_KEY = "ucatVrSeen";
  function loadSeen() { try { return JSON.parse(root.localStorage.getItem(SEEN_KEY)) || []; } catch (e) { return []; } }
  function saveSeen(ids) { try { root.localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-PASSAGES.length))); } catch (e) {} }

  function generateSets(count) {
    const seen = loadSeen();
    const rank = (id) => { const i = seen.lastIndexOf(id); return i === -1 ? -1 : i; }; // never seen first, then oldest
    const order = shuffle(PASSAGES).sort((a, b) => rank(a.id) - rank(b.id));
    const out = [];
    for (let i = 0; i < count; i++) out.push(buildSet(order[i % order.length]));
    saveSeen(seen.filter((id) => !out.some((s) => s.templateId === id)).concat(out.map((s) => s.templateId)));
    return out;
  }

  const api = {
    section: "vr",
    name: "Verbal Reasoning",
    timedQuestions: 44,          // real subtest: 44 questions (11 passages × 4)
    timedSeconds: 22 * 60,       // real subtest: 22 minutes
    questionsPerSet: 4,
    calculator: false,           // no calculator in the real VR subtest
    setupBlurb: "Each passage is followed by 4 questions: decide whether a statement is True, False or Can't tell from the passage alone, or pick the best of 4 answers. Use only what the passage says, not outside knowledge.",
    passages: PASSAGES,
    // Practice categories filter questions by kind; count() caps the size of
    // a practice set because the passage bank is finite.
    categories: [{ id: "mc", label: "Reading comprehension" }, { id: "tf", label: "True / False / Can't tell" }],
    matches: (catId, set, q) => q.kind === catId,
    count: (catId) => PASSAGES.reduce((n, p) => n + p.questions.filter((x) => !catId || x.type === catId).length, 0),
    generateSets,
    _setRandom(fn) { rand = fn || Math.random; },
  };
  root.UCAT_VR = api;
})(typeof window !== "undefined" ? window : globalThis);
