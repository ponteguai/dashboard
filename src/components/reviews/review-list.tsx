import Link from "next/link";
import { Stars } from "@/components/reviews/stars";
import { formatDateTime } from "@/lib/format/date";
import type { OrderReview } from "@/lib/api/types";

/** The reviews of the store, newest first: who, which order, stars and what they wrote. */
export function ReviewList({ reviews }: { reviews: OrderReview[] }) {
  return (
    <ul className="divide-y divide-border">
      {reviews.map((review) => (
        <li key={review.id} className="space-y-1.5 px-4 py-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Stars rating={review.rating} />
            <Link href={`/orders/${review.orderId}`} className="font-mono text-sm font-medium text-primary hover:underline">
              #{review.reference}
            </Link>
            <span className="text-sm">{review.buyerName ?? <span className="text-muted-foreground">Cliente apagado (LGPD)</span>}</span>
            <span className="text-sm text-muted-foreground">{review.storeName}</span>
            <time dateTime={review.createdAt} className="ml-auto whitespace-nowrap text-xs text-muted-foreground">
              {formatDateTime(review.createdAt)}
            </time>
          </div>
          {review.comment ? <p className="whitespace-pre-wrap text-sm">{review.comment}</p> : <p className="text-sm text-muted-foreground">Sem comentário.</p>}
        </li>
      ))}
    </ul>
  );
}
