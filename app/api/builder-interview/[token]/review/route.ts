import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendRenderedEmail } from "@/lib/email";
import { BuilderReviewFeedbackEmail } from "@/components/emails/BuilderReviewFeedbackEmail";
import { generateInterviewContent } from "@/lib/openrouter";
import { createTypefullyDraft, getTypefullyDraftUrl } from "@/lib/typefully";
import {
  bdlsBlogUrl,
  bdlsSiteUrl,
  buildApprovePublishUpdates,
  canAutoRegenerate,
  nextRevisionCount,
  sendBuilderReviewReadyEmail,
} from "@/lib/bdls-autonomous";
import React from "react";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

function getServiceRoleClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

// Statuses where the builder is allowed to see and review content.
const REVIEWABLE_STATUSES = new Set(["submitted", "generating", "ready", "published"]);

async function blogSlugForInterview(
  supabase: ReturnType<typeof getServiceRoleClient>,
  blogPostId: string | null
): Promise<string | null> {
  if (!blogPostId) return null;
  const { data } = await supabase
    .from("blog_posts")
    .select("slug")
    .eq("id", blogPostId)
    .maybeSingle();
  return data?.slug ?? null;
}

// GET — fetch generated content for review page
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const supabase = getServiceRoleClient();

  const { data: interview, error: queryError } = await supabase
    .from("builder_interviews")
    .select(
      `
      id,
      builder_name,
      builder_username,
      status,
      builder_approved_at,
      builder_feedback,
      revision_count,
      blog_post_id,
      generated_blog_markdown,
      generated_twitter_post,
      generated_linkedin_post,
      generated_instagram_caption,
      generated_instagram_carousel_prompt,
      generated_instagram_story_prompt,
      story_video_path,
      story_video_uploaded_at,
      story_video_size_bytes,
      story_video_mime_type
    `
    )
    .eq("token", token)
    .maybeSingle();

  if (queryError) {
    console.error("Review GET query error:", queryError);
    return NextResponse.json(
      { error: queryError.message },
      { status: 500 }
    );
  }

  if (!interview) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  if (!REVIEWABLE_STATUSES.has(interview.status)) {
    return NextResponse.json(
      { error: "not_ready", status: interview.status },
      { status: 409 }
    );
  }

  const slug = await blogSlugForInterview(supabase, interview.blog_post_id);

  return NextResponse.json({
    id: interview.id,
    builderName: interview.builder_name,
    builderUsername: interview.builder_username,
    status: interview.status,
    approvedAt: interview.builder_approved_at,
    previousFeedback: interview.builder_feedback,
    revisionCount: interview.revision_count ?? 0,
    blogUrl: slug ? bdlsBlogUrl(slug) : null,
    content: {
      blogMarkdown: interview.generated_blog_markdown,
      twitterPost: interview.generated_twitter_post,
      linkedinPost: interview.generated_linkedin_post,
      instagramCaption: interview.generated_instagram_caption,
      instagramCarouselPrompt: interview.generated_instagram_carousel_prompt,
      instagramStoryPrompt: interview.generated_instagram_story_prompt,
    },
    video: interview.story_video_path
      ? {
          uploadedAt: interview.story_video_uploaded_at,
          sizeBytes: interview.story_video_size_bytes,
          mimeType: interview.story_video_mime_type,
        }
      : null,
  });
}

async function notifyAdminRevisionLimit(interview: {
  id: string;
  builder_name: string | null;
  builder_username: string;
  feedback: string;
}) {
  const siteUrl = bdlsSiteUrl();
  await sendRenderedEmail({
    to: process.env.NOTIFY_EMAIL || "",
    subject: `✍️ ${interview.builder_name || interview.builder_username} pidió una 3ª ronda de cambios`,
    react: React.createElement(BuilderReviewFeedbackEmail, {
      builderName: interview.builder_name || interview.builder_username,
      builderUsername: interview.builder_username,
      approved: false,
      feedback: interview.feedback,
      adminUrl: `${siteUrl}/admin/interviews/${interview.id}`,
    }),
  });
}

// POST — builder approves or requests changes
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const body = await request.json().catch(() => null);

  if (!body || typeof body.approved !== "boolean") {
    return NextResponse.json({ error: "Body inválido." }, { status: 400 });
  }

  const feedback: string | null =
    typeof body.feedback === "string" && body.feedback.trim().length > 0
      ? body.feedback.trim().slice(0, 4000)
      : null;

  // Require feedback when requesting changes
  if (!body.approved && !feedback) {
    return NextResponse.json(
      { error: "Necesitamos un comentario para saber qué cambiar." },
      { status: 400 }
    );
  }

  const supabase = getServiceRoleClient();

  const { data: interview, error: queryError } = await supabase
    .from("builder_interviews")
    .select("*")
    .eq("token", token)
    .maybeSingle();

  if (queryError) {
    console.error("Review POST query error:", queryError);
    return NextResponse.json(
      { error: queryError.message },
      { status: 500 }
    );
  }

  if (!interview) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  if (!REVIEWABLE_STATUSES.has(interview.status)) {
    return NextResponse.json(
      { error: "not_ready", status: interview.status },
      { status: 409 }
    );
  }

  if (body.approved) {
    if (interview.status === "published" && interview.builder_approved_at) {
      const slug = await blogSlugForInterview(supabase, interview.blog_post_id);
      return NextResponse.json({
        success: true,
        approved: true,
        published: true,
        blogUrl: slug ? bdlsBlogUrl(slug) : null,
      });
    }

    const nowIso = new Date().toISOString();
    const plan = buildApprovePublishUpdates({
      status: interview.status,
      blogPostId: interview.blog_post_id,
      nowIso,
    });
    if (!plan.ok) {
      return NextResponse.json({ error: plan.error }, { status: 400 });
    }

    const { error: blogError } = await supabase
      .from("blog_posts")
      .update(plan.blog)
      .eq("id", interview.blog_post_id);

    if (blogError) {
      return NextResponse.json({ error: blogError.message }, { status: 500 });
    }

    const { error: interviewError } = await supabase
      .from("builder_interviews")
      .update({
        ...plan.interview,
        builder_feedback: feedback,
      })
      .eq("id", interview.id);

    if (interviewError) {
      return NextResponse.json({ error: interviewError.message }, { status: 500 });
    }

    const slug = await blogSlugForInterview(supabase, interview.blog_post_id);
    return NextResponse.json({
      success: true,
      approved: true,
      published: true,
      blogUrl: slug ? bdlsBlogUrl(slug) : null,
    });
  }

  const revisionCount = interview.revision_count ?? 0;

  const { error: feedbackErr } = await supabase
    .from("builder_interviews")
    .update({ builder_feedback: feedback })
    .eq("id", interview.id);

  if (feedbackErr) {
    return NextResponse.json({ error: feedbackErr.message }, { status: 500 });
  }

  if (!canAutoRegenerate(revisionCount)) {
    try {
      await notifyAdminRevisionLimit({
        id: interview.id,
        builder_name: interview.builder_name,
        builder_username: interview.builder_username,
        feedback: feedback!,
      });
    } catch (e) {
      console.error("Revision-limit admin email error:", e);
    }

    return NextResponse.json({
      success: true,
      approved: false,
      regenerated: false,
      revisionLimitReached: true,
      revisionCount,
    });
  }

  const nextCount = nextRevisionCount(revisionCount);

  await supabase
    .from("builder_interviews")
    .update({ status: "generating", revision_count: nextCount, generation_error: null })
    .eq("id", interview.id);

  const { data: builderProfile } = await supabase
    .from("profiles")
    .select("id, name, username, image")
    .eq("username", interview.builder_username)
    .maybeSingle();

  let weekLabel: string | undefined;
  if (builderProfile?.id) {
    const { data: win } = await supabase
      .from("showcase_winners")
      .select("week")
      .eq("user_id", builderProfile.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    weekLabel = win?.week || undefined;
  }
  const slugWeek = (weekLabel || "").toLowerCase();
  const slug = slugWeek
    ? `builder-de-la-semana-${interview.builder_username}-${slugWeek}`
    : `builder-de-la-semana-${interview.builder_username}`;
  const blogUrl = `https://huevsite.io/blog/${slug}`;

  let generated;
  try {
    generated = await generateInterviewContent({
      builderName: interview.builder_name,
      builderUsername: interview.builder_username,
      introWhoAreYou: interview.intro_who_are_you || "",
      introOriginStory: interview.intro_origin_story || "",
      introBuildInPublic: interview.intro_build_in_public || "",
      projectsMainProject: interview.projects_main_project || "",
      projectsProblemSolved: interview.projects_problem_solved || "",
      projectsStack: interview.projects_stack || "",
      projectsBiggestChallenge: interview.projects_biggest_challenge || "",
      projectsUsersTraction: interview.projects_users_traction || "",
      projectsLinks: interview.projects_links || "",
      quickfireTool: interview.quickfire_tool || "",
      quickfireInspiration: interview.quickfire_inspiration || "",
      quickfireAdvice: interview.quickfire_advice || "",
      quickfireWhatsNext: interview.quickfire_whats_next || "",
      quickfireWhereToFind: interview.quickfire_where_to_find || "",
      blogUrl,
      revisionFeedback: feedback!,
      previousBlogMarkdown: interview.generated_blog_markdown || "",
      previousTwitterPost: interview.generated_twitter_post || "",
      previousLinkedinPost: interview.generated_linkedin_post || "",
      previousInstagramCaption: interview.generated_instagram_caption || "",
    });
  } catch (aiError: any) {
    await supabase
      .from("builder_interviews")
      .update({
        status: "ready",
        revision_count: revisionCount,
        generation_error: aiError.message,
      })
      .eq("id", interview.id);
    return NextResponse.json(
      { error: "No pudimos regenerar tu nota. Probá de nuevo en un rato." },
      { status: 502 }
    );
  }

  await supabase
    .from("builder_interviews")
    .update({
      generated_blog_markdown: generated.blogMarkdown,
      generated_linkedin_post: generated.linkedinPost,
      generated_twitter_post: generated.twitterPost,
      generated_instagram_caption: generated.instagramCaption,
      generated_instagram_carousel_prompt: generated.instagramCarouselPrompt,
      generated_instagram_story_prompt: generated.instagramStoryPrompt,
    })
    .eq("id", interview.id);

  const authorName =
    builderProfile?.name || interview.builder_name || interview.builder_username;
  const authorUsername = builderProfile?.username || interview.builder_username;
  const authorAvatarUrl =
    builderProfile?.image || `https://huevsite.io/api/og/${authorUsername}`;
  const blogTags = Array.from(
    new Set([...(generated.blogTags || []), "builder-de-la-semana"])
  );

  let targetBlogId: string | null = interview.blog_post_id || null;
  if (!targetBlogId) {
    const { data: bySlug } = await supabase
      .from("blog_posts")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();
    targetBlogId = bySlug?.id || null;
  }

  if (targetBlogId) {
    await supabase
      .from("blog_posts")
      .update({
        title: generated.blogTitle,
        excerpt: generated.blogExcerpt,
        content: generated.blogMarkdown,
        tags: blogTags,
        author_name: authorName,
        author_username: authorUsername,
        author_avatar_url: authorAvatarUrl,
        is_published: false,
        interview_id: interview.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetBlogId);
  } else {
    const { data: inserted } = await supabase
      .from("blog_posts")
      .insert({
        slug,
        title: generated.blogTitle,
        excerpt: generated.blogExcerpt,
        content: generated.blogMarkdown,
        date: new Date().toISOString().split("T")[0],
        tags: blogTags,
        author_name: authorName,
        author_username: authorUsername,
        author_avatar_url: authorAvatarUrl,
        is_published: false,
        interview_id: interview.id,
      })
      .select("id")
      .single();
    targetBlogId = inserted?.id ?? null;
  }

  let xDraftId: number | null = null;
  let xDraftUrl: string | null = null;
  let liDraftId: number | null = null;
  let liDraftUrl: string | null = null;
  try {
    const x = await createTypefullyDraft(generated.twitterPost);
    xDraftId = x.id;
    xDraftUrl = getTypefullyDraftUrl(x.id);
  } catch (e) {
    console.error("Typefully X draft error:", e);
  }
  try {
    const li = await createTypefullyDraft(generated.linkedinPost);
    liDraftId = li.id;
    liDraftUrl = getTypefullyDraftUrl(li.id);
  } catch (e) {
    console.error("Typefully LinkedIn draft error:", e);
  }

  await supabase
    .from("builder_interviews")
    .update({
      status: "ready",
      generation_error: null,
      blog_post_id: targetBlogId,
      typefully_x_draft_id: xDraftId?.toString(),
      typefully_x_draft_url: xDraftUrl,
      typefully_linkedin_draft_id: liDraftId?.toString(),
      typefully_linkedin_draft_url: liDraftUrl,
    })
    .eq("id", interview.id);

  try {
    const sent = await sendBuilderReviewReadyEmail({
      to: interview.builder_email,
      builderName: interview.builder_name || interview.builder_username,
      token,
    });
    if (sent) {
      await supabase
        .from("builder_interviews")
        .update({ builder_review_sent_at: new Date().toISOString() })
        .eq("id", interview.id);
    }
  } catch (e) {
    console.error("Builder review-ready email error:", e);
  }

  return NextResponse.json({
    success: true,
    approved: false,
    regenerated: true,
    revisionCount: nextCount,
    content: {
      blogMarkdown: generated.blogMarkdown,
      twitterPost: generated.twitterPost,
      linkedinPost: generated.linkedinPost,
      instagramCaption: generated.instagramCaption,
      instagramCarouselPrompt: generated.instagramCarouselPrompt,
      instagramStoryPrompt: generated.instagramStoryPrompt,
    },
  });
}
