import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from "firebase/firestore";

const projectId = "demo-tabe3-rules";
const rules = fs.readFileSync("firestore.rules", "utf8");
const futureDate = new Date("2099-01-01T00:00:00.000Z");
const expiredDate = new Date("2020-01-01T00:00:00.000Z");
const stageA = "تالتة ثانوي";
const stageB = "أولى إعدادي";
const stageC = "بكالوريا - أولى ثانوي";

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules }
  });
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await setDoc(doc(db, "platformSettings", "access"), {
      trialStartAt: new Date(Date.now() - 60 * 1000),
      trialEndAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      trialDays: 10
    });

    await setDoc(doc(db, "students", "student-a"), {
      name: "طالب أ",
      stage: stageA,
      status: "active",
      subscriptionEnd: futureDate,
      pointsBalance: 100
    });
    await setDoc(doc(db, "students", "student-b"), {
      name: "طالب ب",
      stage: stageB,
      status: "active",
      subscriptionEnd: futureDate
    });
    await setDoc(doc(db, "students", "student-expired"), {
      name: "طالب منتهي",
      stage: stageA,
      status: "active",
      subscriptionEnd: expiredDate
    });
    await setDoc(doc(db, "students", "student-bac"), {
      name: "طالب بكالوريا",
      stage: stageC,
      status: "active",
      subscriptionEnd: futureDate
    });

    await setDoc(doc(db, "lessons", "lesson-a"), {
      title: "درس أ",
      stage: stageA,
      status: "published"
    });
    await setDoc(doc(db, "lessons", "lesson-b"), {
      title: "درس ب",
      stage: stageB,
      status: "published"
    });
    await setDoc(doc(db, "lessons", "lesson-bac"), {
      title: "درس بكالوريا",
      stage: stageC,
      status: "published"
    });
    await setDoc(doc(db, "studyTasks", "task-bac"), {
      title: "مهمة بكالوريا",
      description: "مهمة خاصة بالقسم",
      stage: stageC,
      status: "published"
    });
    await setDoc(doc(db, "studyTasks", "task-prep"), {
      title: "مهمة إعدادي",
      description: "مهمة قسم آخر",
      stage: stageB,
      status: "published"
    });

    await setDoc(doc(db, "parents", "parent-a"), {
      name: "ولي أمر أ",
      subscriptionStatus: "active",
      subscriptionEnd: futureDate
    });
    await setDoc(doc(db, "parentLinks", "parent-a"), {
      studentUid: "student-a"
    });
    await setDoc(doc(db, "parents", "parent-expired"), {
      name: "ولي أمر منتهي",
      subscriptionStatus: "active",
      subscriptionEnd: expiredDate
    });
    await setDoc(doc(db, "parentLinks", "parent-expired"), {
      studentUid: "student-a"
    });
    await setDoc(doc(db, "attendance", "attendance-a"), {
      studentUid: "student-a",
      studentName: "طالب أ",
      stage: stageA,
      day: "2026-12-11",
      status: "present"
    });
    await setDoc(doc(db, "attendance", "attendance-b"), {
      studentUid: "student-b",
      studentName: "طالب ب",
      stage: stageB,
      day: "2026-12-11",
      status: "present"
    });

    await setDoc(doc(db, "teachers", "teacher-a"), {
      name: "مدرس أ",
      status: "active",
      subscriptionStatus: "active",
      subscriptionEnd: futureDate,
      stage: stageA
    });
    await setDoc(doc(db, "teachers", "teacher-expired"), {
      name: "مدرس منتهي",
      status: "active",
      subscriptionStatus: "active",
      subscriptionEnd: expiredDate,
      stage: stageA
    });

    await setDoc(doc(db, "staff", "staff-a"), {
      status: "active",
      department: "المتابعة التعليمية"
    });
    await setDoc(doc(db, "staffTasks", "task-a"), {
      assignedTo: "staff-a",
      title: "متابعة طالب",
      description: "مهمة متابعة",
      status: "open",
      createdBy: "admin",
      createdAt: new Date()
    });

    await setDoc(doc(db, "assignments", "assignment-a"), {
      stage: stageA,
      subject: "علوم",
      title: "واجب تجريبي",
      description: "وصف الواجب",
      dueAt: futureDate,
      status: "published",
      createdBy: "admin",
      creatorRole: "admin"
    });
  });
});


test("active student can create and read a public alias but cannot read another stage profile", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "studentPublicProfiles", "student-b"), {
      displayName: "اسم طالب ب",
      stage: stageB,
      updatedAt: new Date()
    });
  });
  const db = env.authenticatedContext("student-a").firestore();
  await assertSucceeds(setDoc(doc(db, "studentPublicProfiles", "student-a"), {
    displayName: "عاشق الكيمياء",
    stage: stageA,
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(getDoc(doc(db, "studentPublicProfiles", "student-a")));
  await assertFails(getDoc(doc(db, "studentPublicProfiles", "student-b")));
  await assertFails(setDoc(doc(db, "studentPublicProfiles", "student-b"), {
    displayName: "اسم مزيف",
    stage: stageB,
    updatedAt: serverTimestamp()
  }));
});

test("student public profile cannot contain real-name or contact fields", async () => {
  const db = env.authenticatedContext("student-a").firestore();
  await assertFails(setDoc(doc(db, "studentPublicProfiles", "student-a"), {
    displayName: "عاشق الكيمياء",
    realName: "اسم حقيقي",
    stage: stageA,
    updatedAt: serverTimestamp()
  }));
});

test("legacy student with an expired subscription can still create a public alias", async () => {
  const db = env.authenticatedContext("student-expired").firestore();
  await assertSucceeds(setDoc(doc(db, "studentPublicProfiles", "student-expired"), {
    displayName: "طالب نشيط",
    stage: stageA,
    updatedAt: serverTimestamp()
  }));
});

test("student can check in only for the current UTC day", async () => {
  const db = env.authenticatedContext("student-a").firestore();
  const day = new Date().toISOString().slice(0, 10);
  const parts = day.split("-").map(Number);
  const todayRef = doc(db, "attendance", "student-a_" + day);
  await assertSucceeds(setDoc(todayRef, {
    studentUid: "student-a",
    studentName: "طالب أ",
    stage: stageA,
    day,
    dayYear: parts[0],
    dayMonth: parts[1],
    dayOfMonth: parts[2],
    status: "present",
    checkedInAt: serverTimestamp()
  }));

  const future = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const futureParts = future.split("-").map(Number);
  await assertFails(setDoc(doc(db, "attendance", "student-a_" + future), {
    studentUid: "student-a",
    studentName: "طالب أ",
    stage: stageA,
    day: future,
    dayYear: futureParts[0],
    dayMonth: futureParts[1],
    dayOfMonth: futureParts[2],
    status: "present",
    checkedInAt: serverTimestamp()
  }));
});

test("new student account requires admin approval before learning access", async () => {
  const db = env.authenticatedContext("student-new", { email: "new@student.test" }).firestore();
  await assertSucceeds(setDoc(doc(db, "students", "student-new"), {
    name: "طالب جديد",
    stage: stageA,
    email: "new@student.test",
    status: "pending",
    createdAt: serverTimestamp(),
    createdBy: "student-new"
  }));
  await assertSucceeds(getDoc(doc(db, "students", "student-new")));
  await assertFails(getDoc(doc(db, "lessons", "lesson-a")));
});

test("student cannot create an account with privileged admin fields", async () => {
  const db = env.authenticatedContext("student-new", { email: "new@student.test" }).firestore();
  await assertFails(setDoc(doc(db, "students", "student-new"), {
    name: "طالب جديد",
    stage: stageA,
    email: "new@student.test",
    status: "active",
    pointsBalance: 100000,
    createdAt: serverTimestamp(),
    createdBy: "student-new"
  }));
});

test("legacy payment request collections cannot accept new charge requests", async () => {
  const studentDb = env.authenticatedContext("student-a").firestore();
  const parentDb = env.authenticatedContext("parent-a").firestore();
  const teacherDb = env.authenticatedContext("teacher-a").firestore();
  await assertFails(addDoc(collection(studentDb, "paymentRequests"), { studentUid: "student-a" }));
  await assertFails(addDoc(collection(studentDb, "campSubscriptionRequests"), { studentUid: "student-a" }));
  await assertFails(addDoc(collection(parentDb, "parentSubscriptionRequests"), { parentUid: "parent-a" }));
  await assertFails(addDoc(collection(teacherDb, "teacherSubscriptionRequests"), { teacherUid: "teacher-a" }));
});

test("student can read only their own student record", async () => {
  const db = env.authenticatedContext("student-a").firestore();
  await assertSucceeds(getDoc(doc(db, "students", "student-a")));
  await assertFails(getDoc(doc(db, "students", "student-b")));
});

test("student can read published lessons for their stage only", async () => {
  const db = env.authenticatedContext("student-a").firestore();
  await assertSucceeds(getDoc(doc(db, "lessons", "lesson-a")));
  await assertFails(getDoc(doc(db, "lessons", "lesson-b")));
});

test("baccalaureate student can read only baccalaureate lessons and tasks", async () => {
  const db = env.authenticatedContext("student-bac").firestore();
  await assertSucceeds(getDoc(doc(db, "lessons", "lesson-bac")));
  await assertFails(getDoc(doc(db, "lessons", "lesson-a")));
  const ownTasks = query(
    collection(db, "studyTasks"),
    where("stage", "==", stageC),
    where("status", "==", "published")
  );
  const ownSnapshot = await assertSucceeds(getDocs(ownTasks));
  assert.equal(ownSnapshot.size, 1);
  const otherTasks = query(
    collection(db, "studyTasks"),
    where("stage", "==", stageB),
    where("status", "==", "published")
  );
  await assertFails(getDocs(otherTasks));
});

test("legacy student with expired subscription retains free learning access", async () => {
  const db = env.authenticatedContext("student-expired").firestore();
  await assertSucceeds(getDoc(doc(db, "lessons", "lesson-a")));
});

test("active teacher can view attendance records for their stage only", async () => {
  const db = env.authenticatedContext("teacher-a").firestore();
  const ownStage = query(
    collection(db, "attendance"),
    where("stage", "==", stageA)
  );
  const otherStage = query(
    collection(db, "attendance"),
    where("stage", "==", stageB)
  );
  const ownSnapshot = await assertSucceeds(getDocs(ownStage));
  assert.equal(ownSnapshot.size, 1);
  await assertFails(getDocs(otherStage));
});

test("approved teacher with legacy expired subscription can view attendance records", async () => {
  const db = env.authenticatedContext("teacher-expired").firestore();
  const records = query(
    collection(db, "attendance"),
    where("stage", "==", stageA)
  );
  await assertSucceeds(getDocs(records));
});

test("parent can query attendance for the linked child only without payment", async () => {
  const db = env.authenticatedContext("parent-a").firestore();
  const ownRecords = query(
    collection(db, "attendance"),
    where("studentUid", "==", "student-a")
  );
  const otherRecords = query(
    collection(db, "attendance"),
    where("studentUid", "==", "student-b")
  );
  const ownSnapshot = await assertSucceeds(getDocs(ownRecords));
  assert.equal(ownSnapshot.size, 1);
  await assertFails(getDocs(otherRecords));
});

test("linked parent with legacy expired subscription can view the linked child attendance only", async () => {
  const db = env.authenticatedContext("parent-expired").firestore();
  const records = query(
    collection(db, "attendance"),
    where("studentUid", "==", "student-a")
  );
  await assertSucceeds(getDocs(records));
});

test("active teacher can submit pending content for their stage", async () => {
  const db = env.authenticatedContext("teacher-a").firestore();
  await assertSucceeds(addDoc(collection(db, "learningContent"), {
    stage: stageA,
    subject: "علوم",
    title: "شرح تجريبي",
    type: "text",
    url: "",
    body: "محتوى تجريبي",
    status: "pending",
    createdAt: serverTimestamp(),
    createdBy: "teacher-a",
    creatorRole: "teacher"
  }));
});

test("approved teacher can submit content without a subscription or expiry date", async () => {
  const db = env.authenticatedContext("teacher-expired").firestore();
  await assertSucceeds(addDoc(collection(db, "learningContent"), {
    stage: stageA,
    subject: "علوم",
    title: "شرح مجاني للطلاب",
    type: "text",
    url: "",
    body: "محتوى تجريبي",
    status: "pending",
    createdAt: serverTimestamp(),
    createdBy: "teacher-expired",
    creatorRole: "teacher"
  }));
});

test("student can submit their own assignment but cannot change grading fields", async () => {
  const db = env.authenticatedContext("student-a").firestore();
  const submission = doc(db, "assignmentSubmissions", "student-a_assignment-a");
  await assertSucceeds(setDoc(submission, {
    studentUid: "student-a",
    studentName: "طالب أ",
    stage: stageA,
    assignmentId: "assignment-a",
    assignmentTitle: "واجب تجريبي",
    answerText: "إجابة الطالب",
    answerUrl: "",
    status: "submitted",
    submittedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(submission, { grade: 100, feedback: "تم التصحيح" }));
});

test("staff member can update task status but cannot rewrite task details", async () => {
  const db = env.authenticatedContext("staff-a").firestore();
  const task = doc(db, "staffTasks", "task-a");
  await assertFails(updateDoc(task, { description: "تغيير غير مسموح" }));
  await assertSucceeds(updateDoc(task, {
    status: "in_progress",
    startedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
});

test("community post starts pending and cannot be published by a student", async () => {
  const db = env.authenticatedContext("student-a").firestore();
  const post = doc(db, "communityPosts", "post-a");
  await assertSucceeds(setDoc(post, {
    studentUid: "student-a",
    studentName: "طالب أ",
    stage: stageA,
    text: "سؤال دراسي تجريبي",
    status: "pending",
    createdAt: serverTimestamp()
  }));
  await assertFails(updateDoc(post, { status: "published" }));
});


test("active student can create and read only their own support tickets", async () => {
  const db = env.authenticatedContext("student-a").firestore();
  const created = await assertSucceeds(addDoc(collection(db, "supportTickets"), {
    ownerUid: "student-a",
    ownerRole: "student",
    studentUid: "student-a",
    category: "study",
    assignedDepartment: "المتابعة التعليمية",
    subject: "مساعدة في تنظيم المذاكرة",
    message: "أحتاج مساعدة في ترتيب مهام الأسبوع.",
    status: "open",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    adminReply: "",
    repliedAt: null
  }));
  await assertSucceeds(getDoc(doc(db, "supportTickets", created.id)));
  const otherDb = env.authenticatedContext("student-b").firestore();
  await assertFails(getDoc(doc(otherDb, "supportTickets", created.id)));
});

test("linked parent with legacy expired subscription can create a support ticket", async () => {
  const db = env.authenticatedContext("parent-expired").firestore();
  await assertSucceeds(addDoc(collection(db, "supportTickets"), {
    ownerUid: "parent-expired",
    ownerRole: "parent",
    studentUid: "student-a",
    category: "other",
    assignedDepartment: "خدمة العملاء",
    subject: "استفسار",
    message: "أحتاج معرفة حالة الحساب.",
    status: "open",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    adminReply: "",
    repliedAt: null
  }));
});

test("only admin can reply to support tickets", async () => {
  const adminUid = "Tcj3Ush1wiXQHhq7r25TV8fr4FI2";
  const adminDb = env.authenticatedContext(adminUid).firestore();
  const ticket = doc(adminDb, "supportTickets", "ticket-a");
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "supportTickets", "ticket-a"), {
      ownerUid: "student-a",
      ownerRole: "student",
      studentUid: "student-a",
      category: "technical",
      assignedDepartment: "خدمة العملاء",
      subject: "مشكلة دخول",
      message: "لا أستطيع الدخول للحساب.",
      status: "open",
      createdAt: new Date(),
      updatedAt: new Date(),
      adminReply: "",
      repliedAt: null
    });
  });
  await assertSucceeds(updateDoc(ticket, {
    adminReply: "تم استلام طلبك، وجارٍ مراجعته.",
    status: "answered",
    repliedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  const studentDb = env.authenticatedContext("student-a").firestore();
  await assertFails(updateDoc(doc(studentDb, "supportTickets", "ticket-a"), {
    adminReply: "تعديل غير مصرح",
    status: "answered",
    repliedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
});


test("active staff can read and reply only to tickets assigned to their department", async () => {
  const db = env.authenticatedContext("staff-a").firestore();
  const ticketRef = doc(db, "supportTickets", "ticket-dept");
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "supportTickets", "ticket-dept"), {
      ownerUid: "student-a",
      ownerRole: "student",
      studentUid: "student-a",
      category: "study",
      assignedDepartment: "المتابعة التعليمية",
      subject: "تنظيم المذاكرة",
      message: "أحتاج مساعدة في تنظيم المهام.",
      status: "open",
      createdAt: new Date(),
      updatedAt: new Date(),
      adminReply: "",
      repliedAt: null
    });
    await setDoc(doc(context.firestore(), "supportTickets", "ticket-tech"), {
      ownerUid: "student-a",
      ownerRole: "student",
      studentUid: "student-a",
      category: "technical",
      assignedDepartment: "خدمة العملاء",
      subject: "مشكلة فنية",
      message: "لا أستطيع فتح الصفحة.",
      status: "open",
      createdAt: new Date(),
      updatedAt: new Date(),
      adminReply: "",
      repliedAt: null
    });
  });
  const own = await assertSucceeds(getDoc(ticketRef));
  assert.equal(own.data().assignedDepartment, "المتابعة التعليمية");
  await assertFails(getDoc(doc(db, "supportTickets", "ticket-tech")));
  await assertSucceeds(updateDoc(ticketRef, {
    staffReply: "سنساعدك في ترتيب المهام.",
    staffRepliedBy: "staff-a",
    staffRepliedAt: serverTimestamp(),
    status: "answered",
    updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(db, "supportTickets", "ticket-tech"), {
    staffReply: "رد غير مصرح",
    staffRepliedBy: "staff-a",
    staffRepliedAt: serverTimestamp(),
    status: "answered",
    updatedAt: serverTimestamp()
  }));
});


test("support chat messages are visible only to the ticket owner, assigned staff, and admin", async () => {
  const adminUid = "Tcj3Ush1wiXQHhq7r25TV8fr4FI2";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "supportTickets", "chat-a"), {
      ownerUid: "student-a",
      ownerRole: "student",
      studentUid: "student-a",
      category: "study",
      assignedDepartment: "المتابعة التعليمية",
      subject: "محادثة تجريبية",
      message: "أحتاج مساعدة.",
      status: "open",
      createdAt: new Date(),
      updatedAt: new Date(),
      adminReply: "",
      repliedAt: null
    });
  });
  const studentDb = env.authenticatedContext("student-a").firestore();
  const message = await assertSucceeds(addDoc(collection(studentDb, "supportMessages"), {
    ticketId: "chat-a",
    ownerUid: "student-a",
    studentUid: "student-a",
    assignedDepartment: "المتابعة التعليمية",
    senderUid: "student-a",
    senderRole: "student",
    text: "ممكن تساعدوني؟",
    createdAt: serverTimestamp()
  }));
  await assertSucceeds(getDoc(doc(studentDb, "supportMessages", message.id)));
  await assertSucceeds(getDocs(query(collection(studentDb, "supportMessages"), where("ownerUid", "==", "student-a"))));
  const otherDb = env.authenticatedContext("student-b").firestore();
  await assertFails(getDoc(doc(otherDb, "supportMessages", message.id)));
  const staffDb = env.authenticatedContext("staff-a").firestore();
  await assertSucceeds(getDoc(doc(staffDb, "supportMessages", message.id)));
  await assertSucceeds(getDocs(query(collection(staffDb, "supportMessages"), where("assignedDepartment", "==", "المتابعة التعليمية"))));
  await assertSucceeds(addDoc(collection(staffDb, "supportMessages"), {
    ticketId: "chat-a",
    ownerUid: "student-a",
    studentUid: "student-a",
    assignedDepartment: "المتابعة التعليمية",
    senderUid: "staff-a",
    senderRole: "staff",
    text: "أهلًا، هنساعدك.",
    createdAt: serverTimestamp()
  }));
  const adminDb = env.authenticatedContext(adminUid).firestore();
  await assertSucceeds(addDoc(collection(adminDb, "supportMessages"), {
    ticketId: "chat-a",
    ownerUid: "student-a",
    studentUid: "student-a",
    assignedDepartment: "المتابعة التعليمية",
    senderUid: adminUid,
    senderRole: "admin",
    text: "تمت مراجعة المحادثة.",
    createdAt: serverTimestamp()
  }));
});

test("wellbeing support requests route only to the wellbeing department", async () => {
  const db = env.authenticatedContext("student-a").firestore();
  await assertSucceeds(addDoc(collection(db, "supportTickets"), {
    ownerUid: "student-a",
    ownerRole: "student",
    studentUid: "student-a",
    category: "wellbeing",
    assignedDepartment: "الدعم والإرشاد",
    subject: "محتاج مساندة",
    message: "محتاج أتكلم مع حد من الفريق.",
    status: "open",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    adminReply: "",
    repliedAt: null
  }));
  await assertFails(addDoc(collection(db, "supportTickets"), {
    ownerUid: "student-a",
    ownerRole: "student",
    studentUid: "student-a",
    category: "wellbeing",
    assignedDepartment: "خدمة العملاء",
    subject: "محتاج مساندة",
    message: "محتاج أتكلم مع حد من الفريق.",
    status: "open",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    adminReply: "",
    repliedAt: null
  }));
});


test("active student can save and read only their own foundation progress", async () => {
  const db = env.authenticatedContext("student-a").firestore();
  const progress = doc(db, "foundationProgress", "student-a_ta_math");
  console.log("FOUNDATION STEP 1 create own progress");
  await assertSucceeds(setDoc(progress, {
    uid: "student-a", stage: stageA, subject: "math",
    completedSteps: [true, false, true, false], updatedAt: serverTimestamp()
  }));
  console.log("FOUNDATION STEP 2 read own progress");
  const saved = await assertSucceeds(getDoc(progress));
  assert.deepEqual(saved.data().completedSteps, [true, false, true, false]);
  console.log("FOUNDATION STEP 3 update own progress");
  await assertSucceeds(updateDoc(progress, {
    completedSteps: [true, true, true, false], updatedAt: serverTimestamp()
  }));
  const otherDb = env.authenticatedContext("student-b").firestore();
  await assertFails(getDoc(doc(otherDb, "foundationProgress", "student-a_ta_math")));
  await assertFails(setDoc(doc(otherDb, "foundationProgress", "student-b_wrong_stage"), {
    uid: "student-b", stage: stageA, subject: "math",
    completedSteps: [false, false, false, false], updatedAt: serverTimestamp()
  }));
});


test("student can request secret surprise after reaching points but cannot see secret or award points", async () => {
  const adminUid = "Tcj3Ush1wiXQHhq7r25TV8fr4FI2";
  const adminDb = env.authenticatedContext(adminUid).firestore();
  console.log("REWARD STEP 1 admin creates settings");
  await assertSucceeds(setDoc(doc(adminDb, "rewardSettings", "current"), {
    goalPoints: 100, active: true, updatedAt: serverTimestamp(), updatedBy: adminUid
  }));
  console.log("REWARD STEP 2 admin creates secret");
  await assertSucceeds(setDoc(doc(adminDb, "rewardSecrets", "current"), {
    name: "هدية سرية", details: "لا تظهر للطالب"
  }));
  const studentDb = env.authenticatedContext("student-a").firestore();
  console.log("REWARD STEP 3 student reads settings");
  await assertSucceeds(getDoc(doc(studentDb, "rewardSettings", "current")));
  console.log("REWARD STEP 4 student denied secret");
  await assertFails(getDoc(doc(studentDb, "rewardSecrets", "current")));
  console.log("REWARD STEP 5 student creates request");
  await assertSucceeds(setDoc(doc(studentDb, "rewardRequests", "student-a"), {
    studentUid: "student-a", studentName: "طالب أ", stage: stageA,
    goalPoints: 100, status: "pending", createdAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(env.authenticatedContext("student-b").firestore(), "rewardRequests", "student-b"), {
    studentUid: "student-b", studentName: "طالب ب", stage: stageB,
    goalPoints: 100, status: "pending", createdAt: serverTimestamp()
  }));
  await assertFails(addDoc(collection(studentDb, "rewardLedger"), {
    studentUid: "student-a", points: 100, reason: "نقاط ذاتية",
    kind: "award", createdAt: serverTimestamp(), createdBy: "student-a"
  }));
});

test("legacy student with expired subscription can save foundation progress", async () => {
  const db = env.authenticatedContext("student-expired").firestore();
  await assertSucceeds(setDoc(doc(db, "foundationProgress", "student-expired_math"), {
    uid: "student-expired", stage: stageA, subject: "math",
    completedSteps: [false, false, false, false], updatedAt: serverTimestamp()
  }));
});


test("assigned active student can submit an automatic study plan for staff review; assigned staff can publish it", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "followupAssignments", "student-a"), {
      studentUid: "student-a", staffUid: "staff-a", groupId: "group-a",
      stage: stageA, subject: "الرياضيات", studentName: "طالب أ",
      assignedAt: new Date(), assignedBy: "admin"
    });
  });
  const studentDb = env.authenticatedContext("student-a").firestore();
  const planRef = doc(studentDb, "followupPlans", "student-a");
  await assertSucceeds(setDoc(planRef, {
    studentUid: "student-a", staffUid: "staff-a", studentName: "طالب أ",
    stage: stageA, status: "draft", title: "خطتي مع تابع",
    tasks: ["اليوم 1: مراجعة أساسيات الرياضيات", "اليوم 1: حل تدريبات"],
    reviewDate: "2027-01-02", examDate: "2027-01-10",
    subjects: ["الرياضيات", "العلوم"], weakSubjects: "الرياضيات",
    dailyMinutes: 120, generatedBy: "tabe3-auto-coach",
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(getDoc(planRef));
  const staffDb = env.authenticatedContext("staff-a").firestore();
  const reviewedPlan = await assertSucceeds(getDoc(doc(staffDb, "followupPlans", "student-a")));
  assert.equal(reviewedPlan.data().status, "draft");
  await assertSucceeds(updateDoc(doc(staffDb, "followupPlans", "student-a"), {
    status: "published", tasks: ["خطة راجعها المتابع"], updatedAt: serverTimestamp()
  }));
  const published = await assertSucceeds(getDoc(planRef));
  assert.equal(published.data().status, "published");
});

test("student cannot submit a study plan without an assigned follow-up employee", async () => {
  const db = env.authenticatedContext("student-b").firestore();
  await assertFails(setDoc(doc(db, "followupPlans", "student-b"), {
    studentUid: "student-b", staffUid: "staff-a", studentName: "طالب ب",
    stage: stageB, status: "draft", title: "خطتي مع تابع",
    tasks: ["مراجعة"], reviewDate: "2027-01-02", examDate: "2027-01-10",
    subjects: ["الرياضيات"], weakSubjects: "", dailyMinutes: 90,
    generatedBy: "tabe3-auto-coach", updatedAt: serverTimestamp()
  }));
});


test("self-service study plan remains free after trial and needs no human assignment", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "platformSettings", "access"), {
      trialStartAt: new Date("2025-01-01T00:00:00.000Z"),
      trialEndAt: new Date("2025-01-02T00:00:00.000Z"),
      trialDays: 10
    });
  });
  const db = env.authenticatedContext("student-b").firestore();
  const planRef = doc(db, "studentPlans", "student-b");
  await assertSucceeds(setDoc(planRef, {
    studentUid: "student-b",
    stage: stageB,
    title: "خطة مذاكرتي",
    subjects: ["العلوم", "الرياضيات"],
    weakSubjects: "الجبر",
    examDate: "2027-02-01",
    dailyMinutes: 120,
    tasks: ["مراجعة العلوم", "حل تدريبات الرياضيات"],
    updatedAt: serverTimestamp()
  }));
  const saved = await assertSucceeds(getDoc(planRef));
  assert.equal(saved.data().tasks.length, 2);
  await assertFails(getDoc(doc(env.authenticatedContext("student-a").firestore(), "studentPlans", "student-b")));
});

test("human follow-up is free during the configured ten-day trial", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "followupAssignments", "student-a"), {
      studentUid: "student-a", staffUid: "staff-a", groupId: "group-a",
      stage: stageA, subject: "الرياضيات", studentName: "طالب أ",
      assignedAt: new Date(), assignedBy: "admin"
    });
  });
  const db = env.authenticatedContext("student-a").firestore();
  await assertSucceeds(getDoc(doc(db, "followupAssignments", "student-a")));
  await assertSucceeds(addDoc(collection(db, "followupHelpRequests"), {
    studentUid: "student-a",
    staffUid: "staff-a",
    groupId: "group-a",
    message: "أحتاج مساعدة في ترتيب خطة المذاكرة.",
    status: "open",
    createdAt: serverTimestamp()
  }));
});

test("human follow-up is locked after the trial unless the service is activated", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "platformSettings", "access"), {
      trialStartAt: new Date("2025-01-01T00:00:00.000Z"),
      trialEndAt: new Date("2025-01-11T00:00:00.000Z"),
      trialDays: 10
    });
    await setDoc(doc(db, "followupAssignments", "student-a"), {
      studentUid: "student-a", staffUid: "staff-a", groupId: "group-a",
      stage: stageA, subject: "الرياضيات", studentName: "طالب أ",
      assignedAt: new Date(), assignedBy: "admin"
    });
  });
  const db = env.authenticatedContext("student-a").firestore();
  await assertFails(getDoc(doc(db, "followupAssignments", "student-a")));
  await assertFails(addDoc(collection(db, "followupHelpRequests"), {
    studentUid: "student-a",
    staffUid: "staff-a",
    groupId: "group-a",
    message: "أحتاج مساعدة من المتابع.",
    status: "open",
    createdAt: serverTimestamp()
  }));
  await assertSucceeds(addDoc(collection(db, "humanServiceRequests"), {
    studentUid: "student-a",
    service: "followup",
    message: "أرغب في تفعيل المتابعة البشرية.",
    status: "pending",
    createdAt: serverTimestamp()
  }));
  const ownRequests = await assertSucceeds(getDocs(query(
    collection(db, "humanServiceRequests"),
    where("studentUid", "==", "student-a"),
    where("service", "==", "followup")
  )));
  assert.equal(ownRequests.size, 1);
  await assertFails(setDoc(doc(db, "humanServiceSubscriptions", "student-a_followup"), {
    studentUid: "student-a", service: "followup", status: "active",
    startsAt: new Date(), expiresAt: new Date(Date.now() + 86400000),
    updatedAt: serverTimestamp(), updatedBy: "student-a"
  }));
});

test("admin activation restores paid human follow-up after the trial", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "platformSettings", "access"), {
      trialStartAt: new Date("2025-01-01T00:00:00.000Z"),
      trialEndAt: new Date("2025-01-11T00:00:00.000Z"),
      trialDays: 10
    });
    await setDoc(doc(db, "followupAssignments", "student-a"), {
      studentUid: "student-a", staffUid: "staff-a", groupId: "group-a",
      stage: stageA, subject: "الرياضيات", studentName: "طالب أ",
      assignedAt: new Date(), assignedBy: "admin"
    });
  });
  const adminUid = "Tcj3Ush1wiXQHhq7r25TV8fr4FI2";
  const adminDb = env.authenticatedContext(adminUid).firestore();
  await assertSucceeds(setDoc(doc(adminDb, "humanServiceSubscriptions", "student-a_followup"), {
    studentUid: "student-a",
    service: "followup",
    status: "active",
    startsAt: new Date(Date.now() - 1000),
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    updatedAt: serverTimestamp(),
    updatedBy: adminUid
  }));
  const studentDb = env.authenticatedContext("student-a").firestore();
  await assertSucceeds(getDoc(doc(studentDb, "followupAssignments", "student-a")));
  await assertSucceeds(getDoc(doc(studentDb, "humanServiceSubscriptions", "student-a_followup")));
});
