/* UCAT Situational Judgement scenarios.
 *
 * All scenarios and responses are ORIGINAL, written for this site; people are
 * fictional. Answer keys follow widely published professional standards for
 * students in healthcare (patient safety first, honesty, confidentiality,
 * respect for colleagues and patients, working within your competence,
 * raising concerns through the right channels).
 *
 * Each scenario is one type:
 *   "A" appropriateness: rate how appropriate each response is
 *   "I" importance:      rate how important each consideration is
 * Rating index: 0 = very, 1 = second, 2 = third, 3 = fourth (see SCALES).
 * Scoring (app.js): exact = 1 mark, one step away = half a mark.
 */
(function (root) {
  "use strict";

  const SCALES = {
    A: ["Very appropriate", "Appropriate, but not ideal", "Inappropriate, but not awful", "Very inappropriate"],
    I: ["Very important", "Important", "Of minor importance", "Not important at all"],
  };
  const q = (text, a, why) => ({ text, a, why });

  const SCENARIOS = [
    { id: "bus-list", type: "A", who: "Priya", title: "Handover list on the bus",
      text: "Priya, a medical student, is on the bus home from placement when she sees a fellow student, Tom, reading a printed handover list that shows patients' names and diagnoses. Other passengers could easily see it.",
      qs: [
        q("Priya quietly tells Tom that other passengers might see the list and suggests he put it away.", 0, "It protects patient confidentiality immediately, discreetly and without embarrassing Tom."),
        q("Priya says nothing on the bus but mentions it to Tom the next day.", 2, "Raising it is right, but the confidentiality risk continues in the meantime."),
        q("Priya takes a photo of Tom holding the list to show the medical school.", 3, "Photographing confidential patient information makes the breach worse."),
        q("Later that week, Priya asks Tom whether he knows the hospital's policy on taking patient lists home.", 1, "A sensible follow-up, but on its own it does nothing about the risk on the bus."),
      ] },
    { id: "glasses", type: "I", who: "Daniel", title: "A patient's glasses",
      text: "Daniel, a medical student, is on his way to a compulsory teaching session when an elderly patient on the ward asks him to help find her glasses, which have fallen behind her bed. Helping would make him a few minutes late.",
      qs: [
        q("The patient's comfort and dignity.", 0, "Caring for patients' basic needs is central to a healthcare professional's role."),
        q("That the teaching session is compulsory.", 1, "Attendance matters, but being a few minutes late is a small cost here."),
        q("Whether the tutor will notice that he arrives late.", 3, "Avoiding being noticed is about self-image, not about doing the right thing."),
        q("That helping will only take a few minutes.", 1, "It is relevant because it shows he can help the patient with little impact on his learning."),
      ] },
    { id: "dose-error", type: "A", who: "Aisha", title: "A dose that looks wrong",
      text: "Aisha, a pharmacy student on placement, notices that a medication chart shows a dose ten times higher than the usual dose for that medicine. The prescribing doctor has gone home, and a nurse is about to give the medicine.",
      qs: [
        q("Aisha immediately tells the nurse about her concern before the dose is given.", 0, "Patient safety comes first, and the nurse is the person who can stop the dose right now."),
        q("Aisha says nothing because she is only a student and may be wrong.", 3, "A possible tenfold overdose must be raised; being unsure is not a reason to stay silent."),
        q("Aisha asks her supervising pharmacist to check the chart urgently.", 1, "Involving a senior is good, but the dose might be given meanwhile unless the nurse is also told."),
        q("Aisha corrects the dose on the chart herself.", 3, "Changing a prescription is outside a student's competence and authority."),
      ] },
    { id: "ward-photo", type: "A", who: "Leo", title: "A photo from the ward",
      text: "Leo, a medical student, sees that a classmate, Mia, has posted a photo on social media taken on a hospital ward. A patient's face is partly visible in the background.",
      qs: [
        q("Leo messages Mia privately, points out that the patient is visible and suggests she deletes the post.", 0, "It addresses the breach quickly and respectfully, giving Mia the chance to fix it."),
        q("Leo comments publicly on the post saying it breaches patient confidentiality.", 2, "It raises the issue but humiliates Mia and draws more attention to the patient's image."),
        q("Leo reports Mia to the medical school without speaking to her first.", 1, "Reporting is legitimate, but speaking to her first would remove the photo faster and more fairly."),
        q("Leo ignores it because Mia did not mean any harm.", 3, "Intent doesn't matter: the patient's confidentiality is still being breached."),
      ] },
    { id: "results-ask", type: "A", who: "Sofia", title: "\"What did my blood tests show?\"",
      text: "Sofia, a medical student, is chatting with a patient who asks what his blood tests showed. Sofia saw the results earlier and they suggest a serious condition. The consultant has not yet discussed them with the patient.",
      qs: [
        q("Sofia explains that she is a student and asks the doctor looking after him to come and talk to him about his results.", 0, "Honest, within her competence, and it gets the patient the information from the right person."),
        q("Sofia tells him the results look serious so that he is prepared.", 3, "Breaking significant news is beyond a student's role and could cause distress without support."),
        q("Sofia tells the patient she has not seen the results.", 3, "This is dishonest."),
        q("Sofia says she can't discuss results and changes the subject.", 2, "Not sharing is correct, but she should help him get answers rather than shut the conversation down."),
      ] },
    { id: "group-work", type: "I", who: "Ravi", title: "A quiet group member",
      text: "In a group assignment, Ravi, a medical student, notices that one member, Ellie, has contributed nothing with a week to go before the deadline. Ellie recently mentioned that her mother is unwell.",
      qs: [
        q("Ellie's wellbeing.", 0, "A colleague who may be struggling deserves support, and this may explain her absence."),
        q("Making sure the assignment is completed on time.", 1, "The group has a shared responsibility to deliver the work."),
        q("That Ellie's lack of contribution might lower Ravi's own mark.", 2, "A fair concern, but secondary to Ellie's wellbeing and the group's work."),
        q("What students outside the group think of Ellie.", 3, "Other people's opinions have no bearing on how Ravi should respond."),
      ] },
    { id: "alcohol", type: "A", who: "Grace", title: "A doctor who seems unwell",
      text: "Grace, a final-year medical student, notices that the junior doctor she is shadowing smells strongly of alcohol at the start of a morning shift and seems unsteady on his feet.",
      qs: [
        q("Grace raises her concern promptly with the consultant or the senior nurse in charge.", 0, "Patients may be at risk, so the concern needs to reach someone who can act straight away."),
        q("Grace asks the doctor privately whether he is all right.", 1, "Kind and reasonable, but on its own it may not protect patients."),
        q("Grace says nothing because she is not certain he has been drinking.", 3, "Concerns about patient safety must be raised even without certainty."),
        q("Grace tells other students about it at lunch.", 3, "Gossip harms the colleague and does nothing to protect patients."),
      ] },
    { id: "recording", type: "A", who: "Omar", title: "A lecture recording",
      text: "Omar, a medical student, misses a lecture because he is ill. A classmate offers to send him a recording she made on her phone without the lecturer's permission.",
      qs: [
        q("Omar declines and asks the lecturer whether the slides or an official recording are available.", 0, "He catches up through legitimate means and respects the lecturer's rights."),
        q("Omar accepts the recording and shares it with the whole year group.", 3, "Spreading an unauthorised recording makes the problem much bigger."),
        q("Omar accepts the recording for his own use only.", 2, "Understandable, but it still relies on a recording made without permission."),
        q("Omar asks the classmate if he can borrow her written notes instead.", 0, "A sensible, legitimate way to catch up."),
      ] },
    { id: "interpreter", type: "I", who: "Hannah", title: "A son offers to translate",
      text: "Hannah, a medical student, is asked to take a history from a patient who speaks little English. The patient's 12-year-old son offers to translate.",
      qs: [
        q("Whether a professional interpreter can be arranged.", 0, "Professional interpreters ensure accurate, confidential communication."),
        q("That the patient may not want to discuss personal symptoms in front of her son.", 0, "The patient's privacy and the child's welfare both matter a great deal."),
        q("That using the son would be quicker.", 2, "Speed is relevant but should not outweigh accuracy and privacy."),
        q("That Hannah wants to complete this history for her logbook today.", 3, "Her own paperwork is irrelevant to the patient's care."),
      ] },
    { id: "allergy", type: "A", who: "Kieran", title: "An allergy on the ward round",
      text: "During a ward round, Kieran, a medical student, thinks the consultant has overlooked a patient's penicillin allergy, recorded in the notes, while deciding to prescribe an antibiotic from the penicillin family.",
      qs: [
        q("Kieran politely mentions the allergy to the consultant straight away.", 0, "A possible allergic reaction is a safety issue that should be raised before the prescription is made."),
        q("Kieran waits until after the ward round and tells the junior doctor.", 2, "Raising it is good, but the delay could allow the drug to be given."),
        q("Kieran says nothing, assuming the consultant has already considered it.", 3, "Assuming risks harm to the patient; it is always acceptable to check."),
        q("Kieran quickly rechecks the notes to confirm the allergy before speaking up.", 1, "Checking is sensible, provided it doesn't delay raising the concern."),
      ] },
    { id: "peer-feedback", type: "A", who: "Nadia", title: "Feedback on a presentation",
      text: "Nadia, a medical student, is asked by her tutor to give feedback on a classmate's presentation, which contained several factual errors.",
      qs: [
        q("Nadia gives honest, constructive feedback, noting both the errors and what went well.", 0, "Honest, balanced feedback helps the classmate learn and keeps the information accurate."),
        q("Nadia says the presentation was excellent to avoid upsetting her classmate.", 2, "Kindly meant but dishonest, and the errors go uncorrected."),
        q("Nadia points out the errors in front of the group in a mocking way.", 3, "Unprofessional and disrespectful to a colleague."),
        q("Nadia stays positive in the session but tells the classmate about the errors privately afterwards.", 1, "The errors get corrected, but the group may still have learned the wrong facts."),
      ] },
    { id: "self-discharge", type: "I", who: "Ben", title: "\"I need to go home to my dog\"",
      text: "Ben, a medical student, is talking with a patient who says he wants to leave hospital immediately, against medical advice, because there is nobody to look after his dog.",
      qs: [
        q("The patient's right to make decisions about his own care.", 0, "Patients with capacity can make their own decisions, even ones others disagree with."),
        q("Making sure the doctor responsible for the patient knows.", 0, "The team needs to know so they can explain the risks and plan safely."),
        q("Whether someone else could look after the dog.", 1, "Solving the practical problem might let the patient stay, so it is worth exploring."),
        q("Ben's own view on whether a dog is a good enough reason to leave.", 3, "Ben's personal judgement of the patient's reasons is irrelevant."),
      ] },
    { id: "leaked-answers", type: "A", who: "Zara", title: "Answers in the group chat",
      text: "Before an online quiz that counts towards her grade, Zara, a medical student, is added to a group chat where someone has shared what they claim are the answers.",
      qs: [
        q("Zara tells the course organiser that the answers may have been leaked.", 0, "It protects the fairness of the assessment for everyone."),
        q("Zara leaves the group chat without opening the file and does the quiz herself.", 1, "She acts with integrity, but the leak remains unreported."),
        q("Zara opens the file to see whether the answers are genuine before deciding what to do.", 2, "Looking at the answers compromises her own attempt, even if she means well."),
        q("Zara uses the answers in the quiz.", 3, "This is cheating."),
      ] },
    { id: "complaint", type: "A", who: "Ethan", title: "A patient wants to complain",
      text: "A patient tells Ethan, a medical student, that a nurse was rude to her earlier and that she wants to complain.",
      qs: [
        q("Ethan listens, acknowledges how she feels and explains how she can make a complaint.", 0, "It respects the patient and supports her right to raise concerns."),
        q("Ethan tells her the nurse is very busy and she should let it go.", 3, "Dismissive, and it discourages a patient from raising a legitimate concern."),
        q("Ethan agrees with her that the nurse sounds rude.", 2, "Empathy is good, but he cannot judge without knowing what happened, and it undermines a colleague."),
        q("With her permission, Ethan offers to pass her concerns to the nurse in charge.", 0, "It helps the concern reach someone who can deal with it."),
      ] },
    { id: "wrong-chart", type: "A", who: "Isla", title: "A reading in the wrong chart",
      text: "While practising blood pressure measurements under supervision, Isla, a medical student, realises she recorded a patient's reading in the wrong patient's chart an hour ago.",
      qs: [
        q("Isla immediately tells her supervisor and the nurse looking after both patients.", 0, "Honesty and speed matter: decisions might be made using the wrong reading."),
        q("Isla quietly crosses out the entry without telling anyone.", 3, "Hiding a mistake is dishonest and staff may already have acted on it."),
        q("Isla tells her supervisor at the end of the day.", 2, "Honest, but the delay could affect both patients' care."),
        q("Isla waits to see whether anyone notices.", 3, "Dishonest and unsafe."),
      ] },
    { id: "wedding", type: "I", who: "Chloe", title: "A wedding on a placement day",
      text: "Chloe, a medical student, has a compulsory placement day that clashes with her sister's wedding. The wedding was arranged before the placement timetable was published.",
      qs: [
        q("The medical school's procedure for requesting absence.", 0, "Following the proper process is the professional way to handle it."),
        q("Whether she can make up the placement day another time.", 1, "Making up the time protects her learning."),
        q("How much the event means to Chloe and her family.", 1, "Personal circumstances matter and are a legitimate reason to ask for leave."),
        q("Whether other students have skipped placement days without asking.", 3, "Other people's behaviour doesn't change what Chloe should do."),
      ] },
    { id: "phone-call", type: "A", who: "Marcus", title: "A call from a relative",
      text: "Marcus, a medical student, answers the ward phone. A woman says she is a patient's daughter and asks how her father is doing.",
      qs: [
        q("Marcus explains that he can't share information over the phone and passes the call to the nurse in charge.", 0, "It protects confidentiality and gets the caller to someone who can help properly."),
        q("Marcus gives her a brief update because she sounds worried.", 3, "He can't confirm who she is or whether the patient consents."),
        q("Marcus says he is only a student and hangs up.", 2, "It protects confidentiality, but it is unhelpful and discourteous to a worried relative."),
        q("Marcus asks for her father's date of birth and then tells her about his condition.", 3, "Knowing a date of birth doesn't confirm identity or the patient's consent."),
      ] },
    { id: "unwell-skills", type: "I", who: "Jack", title: "Feeling unwell before a skills session",
      text: "Jack, a medical student, feels unwell and exhausted on the morning of a clinical skills session in which students practise procedures on each other.",
      qs: [
        q("Whether he could put his practice partner at risk.", 0, "The safety of the person he practises on comes first."),
        q("Being honest with the session tutor about how he feels.", 0, "Honesty lets the tutor make a safe decision."),
        q("That he might miss content he needs for his exams.", 1, "His learning matters and he should plan to catch up."),
        q("That his friends will be disappointed if he isn't there.", 3, "Irrelevant to the decision."),
      ] },
  ];

  let rand = Math.random;
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  let seq = 0;
  function buildSet(s) {
    const lead = s.type === "A"
      ? `How appropriate is each of the following responses by ${s.who} in this situation?`
      : `How important is each of the following for ${s.who} to take into account when deciding how to respond?`;
    return {
      id: "sj-" + Date.now().toString(36) + "-" + (seq++), templateId: s.id, title: s.title,
      stimulusHtml: `<p>${esc(s.text)}</p><p class="ucat-sj-lead">${esc(lead)}</p>`,
      questions: s.qs.map((x) => ({
        kind: "rating", prompt: x.text, options: SCALES[s.type].slice(), answer: x.a,
        explanation: `${SCALES[s.type][x.a]}. ${x.why}`,
      })),
    };
  }

  const SEEN_KEY = "ucatSjSeen";
  function loadSeen() { try { return JSON.parse(root.localStorage.getItem(SEEN_KEY)) || []; } catch (e) { return []; } }
  function saveSeen(ids) { try { root.localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-SCENARIOS.length))); } catch (e) {} }
  function generateSets(count) {
    const seen = loadSeen();
    const rank = (id) => seen.lastIndexOf(id);
    const order = shuffle(SCENARIOS).sort((a, b) => rank(a.id) - rank(b.id));
    const out = [];
    for (let i = 0; i < count; i++) out.push(buildSet(order[i % order.length]));
    saveSeen(seen.filter((id) => !out.some((s) => s.templateId === id)).concat(out.map((s) => s.templateId)));
    return out;
  }

  const api = {
    section: "sj",
    name: "Situational Judgement",
    timedQuestions: 69,
    timedSeconds: 26 * 60,
    questionsPerSet: 4,
    calculator: false,
    setupBlurb: "Each scenario is followed by responses to rate for appropriateness, or considerations to rate for importance. An exact match earns a full mark, and an answer one step away earns half a mark.",
    scales: SCALES,
    scenarios: SCENARIOS,
    generateSets,
    _setRandom(fn) { rand = fn || Math.random; },
  };
  root.UCAT_SJ = api;
})(typeof window !== "undefined" ? window : globalThis);
