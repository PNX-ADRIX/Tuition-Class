import type { Metadata } from "next";
import { editCourse } from "@/features/batches/actions";
import { listCourses } from "@/features/batches/service";
import { count } from "@/lib/labels";
import { formatRupees } from "@/lib/money";
import { staffPage } from "@/server/session";
import { CheckField, MoneyField, NumberField, TextArea, TextField } from "@/ui/fields";
import { Form, FormError, Submit } from "@/ui/form";
import { Badge, Empty, PageHead, Panel } from "@/ui/page";
import { Popup } from "@/ui/popup";
import { Cell, Row, Table } from "@/ui/table";

export const metadata: Metadata = { title: "Courses and fees" };

type Course = Awaited<ReturnType<typeof listCourses>>[number];

export default async function CoursesPage() {
  const { db } = await staffPage("setup");
  const courses = await listCourses(db);
  return (
    <>
      <PageHead title="Courses and fees" note="A new fee is used for students who join from now on. It doesn't change what anyone already agreed to pay." back={{ href: "/office/setup", label: "Set-up" }}>
        <CoursePopup />
      </PageHead>
      <Panel flush>
        {courses.length === 0 ? <Empty title="No courses yet">Add the first one, such as Class 10 Maths and Science.</Empty> : (
          <Table label="Courses" head={["Course", "Fee", "Shown", { label: "Change", end: true }]}>
            {courses.map((course) => (
              <Row key={course.id}>
                <Cell><span className="font-semibold">{course.name}</span><span className="block text-soft">{course.classLevel}, {count(course.months, "month")}{course.teaches && `, ${course.teaches}`}</span></Cell>
                <Cell className="whitespace-nowrap tabular-nums">{formatRupees(course.feePaise)}</Cell>
                <Cell>{!course.active ? <Badge>No longer offered</Badge> : course.onWebsite ? <Badge tone="good">On the website</Badge> : <Badge>Office only</Badge>}</Cell>
                <Cell end side><CoursePopup course={course} /></Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}

function CoursePopup({ course }: { course?: Course }) {
  return (
    <Popup label={course ? "Edit" : "New course"} title={course ? "Edit course" : "New course"} look={course ? "plain" : "main"} size={course ? "sm" : "md"}>
      <Form action={editCourse} send={{ id: course?.id ?? null }} className="grid grid-cols-2 gap-4">
        <FormError className="col-span-2" />
        <TextField name="name" label="Name" placeholder="Class 10 Maths and Science" defaultValue={course?.name} className="col-span-2" />
        <TextField name="classLevel" label="Class" placeholder="Class 10" defaultValue={course?.classLevel} className="col-span-2" />
        <MoneyField name="feePaise" label="Full fee" defaultValue={course && course.feePaise / 100} />
        <NumberField name="months" label="Months" defaultValue={course?.months ?? 12} />
        <TextField name="teaches" label="Subjects" placeholder="Maths, Physics, Chemistry" defaultValue={course?.teaches} className="col-span-2" />
        <TextArea name="summary" label="One line for the website" rows={2} defaultValue={course?.summary} className="col-span-2" />
        <CheckField name="onWebsite" label="Show on the website" defaultChecked={course?.onWebsite} className="col-span-2" />
        <CheckField name="active" label="Offered now" hint="Untick it to stop new batches and admissions. Nothing is deleted." defaultChecked={course?.active ?? true} className="col-span-2" />
        <Submit className="col-span-2">Save course</Submit>
      </Form>
    </Popup>
  );
}
