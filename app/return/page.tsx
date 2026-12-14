import Link from 'next/link'
import { redirect } from 'next/navigation'
import { stripe } from '@/lib/stripe/stripe'
import { PaymentStatusWatcher } from './payment-status-watcher'

// Shown when the page is opened without a checkout session, or with one
// Stripe does not recognise, instead of crashing into the error boundary.
function PaymentNotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-semibold">We couldn&apos;t find that payment</h1>
      <p className="text-muted-foreground">
        This page confirms a ticket purchase, and it needs the link you were sent to after checkout.
        If you just paid, check your email for the confirmation, or open the event again.
      </p>
      <Link href="/events" className="text-primary underline underline-offset-4">
        Browse events
      </Link>
    </main>
  )
}

export default async function Return({ searchParams }: { searchParams: Promise<{ session_id?: string | string[], eventSlug?: string }>   }) {
  const { session_id, eventSlug } = await searchParams

  if (typeof session_id !== 'string' || !session_id.trim())
    return <PaymentNotFound />

  let session
  try {
    session = await stripe.checkout.sessions.retrieve(session_id, {
      expand: ['line_items', 'payment_intent']
    })
  } catch (error) {
    console.error('Failed to retrieve checkout session', error)
    return <PaymentNotFound />
  }

  const { status, customer_details } = session
  const customerEmail = customer_details?.email

  if (status === 'open') {
    return redirect('/')
  }

  // Instead of checking session status, we'll use the real-time watcher
  return (
    <PaymentStatusWatcher 
      sessionId={session_id}
      eventId={eventSlug}
      customerEmail={customerEmail}
      paymentUserId={session.metadata?.user_id}
      paymentEventId={session.metadata?.event_id}
    />
  )
}